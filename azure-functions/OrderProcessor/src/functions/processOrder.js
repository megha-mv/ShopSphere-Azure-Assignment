const { app } = require("@azure/functions");

app.storageQueue("processOrder", {
  queueName: "orders",
  connection: "AzureWebJobsStorage",
  handler: async (message, context) => {
    const order = typeof message === "string" ? JSON.parse(message) : message;
    if (!order || !order.orderId) throw new Error("Queue message must include orderId.");
    context.log(`Processing order ${order.orderId}`);
    // Production implementation: update order status in Azure SQL, then emit completion event.
    context.log(`Order ${order.orderId} processing completed (sample handler).`);
  }
});
