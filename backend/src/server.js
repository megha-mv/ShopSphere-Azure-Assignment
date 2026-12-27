const express = require("express");
const cors = require("cors");
const crypto = require("node:crypto");
const path = require("node:path");
const { readDb, writeDb } = require("./store");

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

const metrics = { requests: 0, totalResponseMs: 0, errors: 0 };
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

app.get("/api/health", (_req, res) =>
  res.json({
    status: "healthy",
    service: "shopsphere-api",
    timestamp: new Date().toISOString(),
  }),
);
app.get("/api/products", (_req, res) => res.json(readDb().products));
app.get("/api/orders", (_req, res) => res.json(readDb().orders));

app.post("/api/orders", (req, res) => {
  const items = Array.isArray(req.body.items) ? req.body.items : [];
  if (!items.length)
    return res
      .status(400)
      .json({ error: "An order must contain at least one item." });

  const db = readDb();
  const orderItems = [];
  for (const requested of items) {
    const product = db.products.find((p) => p.id === requested.productId);
    const quantity = Number(requested.quantity);
    if (
      !product ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > product.stock
    ) {
      return res.status(400).json({
        error: `Invalid product or quantity for ${requested.productId}.`,
      });
    }
    orderItems.push({
      productId: product.id,
      name: product.name,
      unitPrice: product.price,
      quantity,
    });
  }

  const total = orderItems.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0,
  );
  const order = {
    id: `ord-${crypto.randomUUID().slice(0, 8)}`,
    items: orderItems,
    total,
    status: "Processing",
    createdAt: new Date().toISOString(),
  };
  db.orders.unshift(order);
  writeDb(db);

  // Local asynchronous worker simulation. The Azure Functions queue-trigger sample is in /azure-functions.
  setTimeout(() => {
    const latest = readDb();
    const target = latest.orders.find((o) => o.id === order.id);
    if (target) {
      target.status = "Completed";
      target.completedAt = new Date().toISOString();
      writeDb(latest);
      console.log(
        JSON.stringify({
          event: "order.completed",
          orderId: order.id,
          total: order.total,
        }),
      );
    }
  }, 4000);

  res.status(201).json(order);
});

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

const frontendPath = path.join(__dirname, "..", "public");

app.use(express.static(frontendPath));

// React single-page application fallback.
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

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

app.listen(PORT, () =>
  console.log(`ShopSphere API listening on http://localhost:${PORT}`),
);
module.exports = app;
