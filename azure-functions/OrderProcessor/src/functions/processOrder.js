const { app } = require("@azure/functions");
const sql = require("mssql");

function getSqlConfig(connectionString) {
  const values = {};

  for (const part of connectionString.split(";")) {
    const index = part.indexOf("=");

    if (index > 0) {
      const key = part.slice(0, index).trim().toLowerCase();
      const value = part.slice(index + 1).trim();
      values[key] = value;
    }
  }

  return {
    server: values["server"]?.replace(/^tcp:/i, "").split(",")[0],
    port: Number(values["server"]?.split(",")[1] || 1433),
    database: values["initial catalog"] || values["database"],
    user: values["user id"] || values["uid"],
    password: values["password"] || values["pwd"],
    options: {
      encrypt: true,
      trustServerCertificate: false,
    },
    pool: {
      max: 2,
      min: 0,
      idleTimeoutMillis: 30000,
    },
  };
}

app.storageQueue("processOrder", {
  queueName: "order-processing",
  connection: "ORDER_QUEUE_CONNECTION_STRING",

  handler: async (message, context) => {
    let order;

    try {
      order = typeof message === "string" ? JSON.parse(message) : message;
    } catch {
      throw new Error("Invalid order queue message.");
    }

    if (!order?.orderId) {
      throw new Error("Queue message must contain orderId.");
    }

    const connectionString = process.env.SQL_CONNECTION_STRING;

    if (!connectionString) {
      throw new Error("SQL_CONNECTION_STRING is not configured.");
    }

    context.log(`Processing order ${order.orderId}`);

    let pool;

    try {
      pool = await sql.connect(getSqlConfig(connectionString));

      const result = await pool
        .request()
        .input("orderId", sql.UniqueIdentifier, order.orderId).query(`
          UPDATE dbo.Orders
          SET
            Status = 'Completed',
            CompletedAt = SYSUTCDATETIME()
          WHERE OrderId = @orderId
            AND Status = 'Processing';
        `);

      if (result.rowsAffected[0] === 0) {
        context.log(
          `Order ${order.orderId} was not updated. It may already be completed or may not exist.`,
        );
      } else {
        context.log(`Order ${order.orderId} marked as Completed.`);
      }
    } catch (error) {
      context.error(`Order processing failed: ${error.message}`);
      throw error;
    } finally {
      if (pool) {
        await pool.close();
      }
    }
  },
});
