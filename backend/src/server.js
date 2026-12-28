const express = require("express");
const cors = require("cors");
const crypto = require("node:crypto");
const path = require("node:path");
const { getPool, sql } = require("./database");
const { BlobServiceClient } = require("@azure/storage-blob");
const { QueueClient } = require("@azure/storage-queue");

// Application Insights
if (process.env.APPLICATIONINSIGHTS_CONNECTION_STRING) {
  try {
    const appInsights = require("applicationinsights");
    appInsights.setup().start();
    console.log("Application Insights SDK started.");
  } catch (error) {
    console.warn("Application Insights could not start:", error.message);
  }
}

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());

// Application metrics
const metrics = {
  requests: 0,
  totalResponseMs: 0,
  errors: 0,
};

app.use((req, res, next) => {
  const started = Date.now();

  res.on("finish", () => {
    const elapsed = Date.now() - started;

    metrics.requests += 1;
    metrics.totalResponseMs += elapsed;

    if (res.statusCode >= 400) metrics.errors += 1;

    console.log(
      JSON.stringify({
        level: "info",
        method: req.method,
        path: req.path,
        status: res.statusCode,
        durationMs: elapsed,
        timestamp: new Date().toISOString(),
      }),
    );
  });

  next();
});

function formatOrderId(id) {
  return `ord-${String(id).replace(/-/g, "").slice(0, 8)}`;
}

function mapOrder(row) {
  return {
    id: formatOrderId(row.OrderId),
    items: [],
    total: Number(row.TotalAmount),
    status: row.Status,
    createdAt: new Date(row.CreatedAt).toISOString(),
    ...(row.CompletedAt
      ? { completedAt: new Date(row.CompletedAt).toISOString() }
      : {}),
  };
}

// Upload order receipt to Azure Blob Storage.
async function uploadOrderReceipt(order) {
  const connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING;

  if (!connectionString) {
    throw new Error("AZURE_STORAGE_CONNECTION_STRING is not configured");
  }

  const blobServiceClient =
    BlobServiceClient.fromConnectionString(connectionString);

  const containerClient =
    blobServiceClient.getContainerClient("order-receipts");

  const blobName = `${order.id}.json`;

  const blockBlobClient = containerClient.getBlockBlobClient(blobName);

  const receipt = {
    orderId: order.id,
    status: order.status,
    total: order.total,
    items: order.items,
    createdAt: order.createdAt,
  };

  await blockBlobClient.uploadData(
    Buffer.from(JSON.stringify(receipt, null, 2)),
    {
      blobHTTPHeaders: {
        blobContentType: "application/json",
      },
    },
  );

  return blobName;
}

// Send the original SQL order GUID to Azure Queue Storage.
// The Functions Queue trigger expects Base64-encoded messages by default.
async function enqueueOrder(orderId) {
  const connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING;

  if (!connectionString) {
    throw new Error("AZURE_STORAGE_CONNECTION_STRING is not configured");
  }

  const queueClient = QueueClient.fromConnectionString(
    connectionString,
    "order-processing",
  );

  await queueClient.createIfNotExists();

  const message = JSON.stringify({ orderId });
  const encodedMessage = Buffer.from(message, "utf8").toString("base64");

  await queueClient.sendMessage(encodedMessage);

  console.log(
    JSON.stringify({
      event: "order.queued",
      orderId,
      queueName: "order-processing",
    }),
  );
}

// Health check
app.get("/api/health", (_req, res) => {
  res.json({
    status: "healthy",
    service: "shopsphere-api",
    timestamp: new Date().toISOString(),
  });
});

// Get products from Azure SQL.
app.get("/api/products", async (_req, res, next) => {
  try {
    const pool = await getPool();

    const result = await pool.request().query(`
      SELECT
        ProductId,
        Name,
        Description,
        UnitPrice,
        ImageUrl,
        StockQuantity
      FROM dbo.Products
      ORDER BY ProductId
    `);

    const products = result.recordset.map((p) => ({
      id: p.ProductId,
      name: p.Name,
      description: p.Description,
      price: Number(p.UnitPrice),
      imageUrl: p.ImageUrl,
      stock: p.StockQuantity,
    }));

    res.json(products);
  } catch (error) {
    next(error);
  }
});

// Get orders and their items from Azure SQL.
app.get("/api/orders", async (_req, res, next) => {
  try {
    const pool = await getPool();

    const result = await pool.request().query(`
      SELECT
        o.OrderId,
        o.Status,
        o.TotalAmount,
        o.CreatedAt,
        o.CompletedAt,
        oi.ProductId,
        p.Name AS ProductName,
        oi.UnitPrice,
        oi.Quantity
      FROM dbo.Orders o
      LEFT JOIN dbo.OrderItems oi ON o.OrderId = oi.OrderId
      LEFT JOIN dbo.Products p ON oi.ProductId = p.ProductId
      ORDER BY o.CreatedAt DESC
    `);

    const orders = new Map();

    for (const row of result.recordset) {
      const key = String(row.OrderId);

      if (!orders.has(key)) {
        orders.set(key, mapOrder(row));
      }

      if (row.ProductId) {
        orders.get(key).items.push({
          productId: row.ProductId,
          name: row.ProductName,
          unitPrice: Number(row.UnitPrice),
          quantity: row.Quantity,
        });
      }
    }

    res.json(Array.from(orders.values()));
  } catch (error) {
    next(error);
  }
});

// Create an order using an Azure SQL transaction.
app.post("/api/orders", async (req, res, next) => {
  const requestedItems = Array.isArray(req.body.items) ? req.body.items : [];

  if (!requestedItems.length) {
    return res.status(400).json({
      error: "An order must contain at least one item.",
    });
  }

  const orderId = crypto.randomUUID();
  let transaction;
  let transactionStarted = false;

  try {
    const pool = await getPool();

    transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.READ_COMMITTED);
    transactionStarted = true;

    const orderItems = [];

    // Sort product IDs to reduce the risk of concurrent lock deadlocks.
    const normalizedItems = requestedItems.map((requested) => ({
      productId: String(requested.productId || ""),
      quantity: Number(requested.quantity),
    }));

    const sortedItems = [...normalizedItems].sort((a, b) =>
      a.productId.localeCompare(b.productId),
    );

    // Validate stock and reserve inventory inside the transaction.
    const validatedItems = new Map();

    for (const requested of sortedItems) {
      if (
        !requested.productId ||
        !Number.isInteger(requested.quantity) ||
        requested.quantity < 1
      ) {
        throw Object.assign(
          new Error(`Invalid product or quantity for ${requested.productId}.`),
          { statusCode: 400 },
        );
      }

      const productResult = await new sql.Request(transaction).input(
        "productId",
        sql.NVarChar(50),
        requested.productId,
      ).query(`
          SELECT ProductId, Name, UnitPrice, StockQuantity
          FROM dbo.Products WITH (UPDLOCK, ROWLOCK)
          WHERE ProductId = @productId
        `);

      const product = productResult.recordset[0];

      if (!product || requested.quantity > product.StockQuantity) {
        throw Object.assign(
          new Error(`Invalid product or quantity for ${requested.productId}.`),
          { statusCode: 400 },
        );
      }

      await new sql.Request(transaction)
        .input("productId", sql.NVarChar(50), requested.productId)
        .input("quantity", sql.Int, requested.quantity).query(`
          UPDATE dbo.Products
          SET StockQuantity = StockQuantity - @quantity
          WHERE ProductId = @productId
        `);

      validatedItems.set(requested.productId, {
        productId: product.ProductId,
        name: product.Name,
        unitPrice: Number(product.UnitPrice),
        quantity: requested.quantity,
      });
    }

    // Preserve the original cart order in the API response.
    for (const requested of normalizedItems) {
      orderItems.push(validatedItems.get(requested.productId));
    }

    const total = orderItems.reduce(
      (sum, item) => sum + item.unitPrice * item.quantity,
      0,
    );

    await new sql.Request(transaction)
      .input("orderId", sql.UniqueIdentifier, orderId)
      .input("total", sql.Decimal(12, 2), total).query(`
        INSERT INTO dbo.Orders (OrderId, Status, TotalAmount)
        VALUES (@orderId, 'Processing', @total)
      `);

    for (const item of orderItems) {
      await new sql.Request(transaction)
        .input("orderId", sql.UniqueIdentifier, orderId)
        .input("productId", sql.NVarChar(50), item.productId)
        .input("quantity", sql.Int, item.quantity)
        .input("unitPrice", sql.Decimal(12, 2), item.unitPrice).query(`
          INSERT INTO dbo.OrderItems
            (OrderId, ProductId, Quantity, UnitPrice)
          VALUES
            (@orderId, @productId, @quantity, @unitPrice)
        `);
    }

    await transaction.commit();
    transactionStarted = false;

    const order = {
      id: formatOrderId(orderId),
      items: orderItems,
      total,
      status: "Processing",
      createdAt: new Date().toISOString(),
    };

    // Upload the order receipt to the private Blob container.
    // A Blob upload failure does not cancel an order already saved in SQL.
    try {
      order.receiptBlobName = await uploadOrderReceipt(order);

      console.log(
        JSON.stringify({
          event: "order.receipt.uploaded",
          orderId: order.id,
          blobName: order.receiptBlobName,
        }),
      );
    } catch (blobError) {
      console.error("Order receipt upload failed:", blobError.message);
    }

    // Queue the order for asynchronous processing by Azure Functions.
    // The order remains Processing until the queue-triggered function updates SQL.
    try {
      await enqueueOrder(orderId);
    } catch (queueError) {
      // The SQL transaction has already committed, so do not pretend the order
      // was rolled back. Log the failure for diagnosis; the order will remain
      // Processing until it is successfully queued/reprocessed.
      console.error("Order queue submission failed:", queueError.message);
    }

    return res.status(201).json(order);
  } catch (error) {
    if (transactionStarted && transaction) {
      try {
        await transaction.rollback();
      } catch (rollbackError) {
        console.error("Transaction rollback failed:", rollbackError.message);
      }
    }

    if (error.statusCode === 400) {
      return res.status(400).json({ error: error.message });
    }

    next(error);
  }
});

// Application metrics.
app.get("/metrics", (_req, res) => {
  const avg = metrics.requests ? metrics.totalResponseMs / metrics.requests : 0;

  res
    .type("text/plain")
    .send(
      [
        "# HELP shopsphere_http_requests_total Total HTTP requests",
        "# TYPE shopsphere_http_requests_total counter",
        `shopsphere_http_requests_total ${metrics.requests}`,
        "# HELP shopsphere_http_errors_total Total HTTP errors",
        "# TYPE shopsphere_http_errors_total counter",
        `shopsphere_http_errors_total ${metrics.errors}`,
        "# HELP shopsphere_http_response_time_avg_ms Average response time in milliseconds",
        "# TYPE shopsphere_http_response_time_avg_ms gauge",
        `shopsphere_http_response_time_avg_ms ${avg.toFixed(2)}`,
      ].join("\n") + "\n",
    );
});

// Serve the React frontend.
const frontendPath = path.join(__dirname, "..", "public");

app.use(express.static(frontendPath));

app.get("*", (req, res, next) => {
  if (
    req.path === "/api" ||
    req.path.startsWith("/api/") ||
    req.path === "/metrics"
  ) {
    return next();
  }

  res.sendFile(path.join(frontendPath, "index.html"), (error) => {
    if (error) next(error);
  });
});

// Global error handler.
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`ShopSphere API listening on port ${PORT}`);
  });
}

module.exports = app;
