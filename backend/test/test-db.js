const { getPool } = require("../src/database");

async function testDatabase() {
  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .query("SELECT DB_NAME() AS databaseName");

    console.log("SQL connection successful!");
    console.log("Connected database:", result.recordset[0].databaseName);

    await pool.close();
  } catch (error) {
    console.error("SQL connection failed:", error.message);
    process.exitCode = 1;
  }
}

testDatabase();
