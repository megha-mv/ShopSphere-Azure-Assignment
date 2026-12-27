const fs = require("fs");
const path = require("path");
const { getPool } = require("../src/database");

async function initializeDatabase() {
  let pool;

  try {
    const schemaPath = path.join(__dirname, "../database/schema.sql");
    const schema = fs.readFileSync(schemaPath, "utf8");

    // SQL Server Management Studio uses GO as a batch separator.
    const batches = schema
      .split(/^\s*GO\s*$/gim)
      .map((batch) => batch.trim())
      .filter(Boolean);

    pool = await getPool();

    for (let i = 0; i < batches.length; i++) {
      await pool.request().batch(batches[i]);
      console.log(`Executed SQL batch ${i + 1}/${batches.length}`);
    }

    console.log("ShopSphere database initialized successfully.");
  } catch (error) {
    console.error("Database initialization failed:", error.message);
    process.exitCode = 1;
  } finally {
    if (pool) await pool.close();
  }
}

initializeDatabase();
