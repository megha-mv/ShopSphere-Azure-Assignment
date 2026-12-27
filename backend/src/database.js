const sql = require("mssql");

function getConfig() {
  const connectionString = process.env.SQL_CONNECTION_STRING;

  if (!connectionString) {
    throw new Error("SQL_CONNECTION_STRING is not configured");
  }

  const values = {};

  for (const part of connectionString.split(";")) {
    const separator = part.indexOf("=");

    if (separator === -1) continue;

    const key = part.slice(0, separator).trim().toLowerCase();
    const value = part.slice(separator + 1).trim();

    values[key] = value;
  }

  const server = values.server?.replace(/^tcp:/i, "").split(",")[0];

  if (
    !server ||
    !values["initial catalog"] ||
    !values["user id"] ||
    !values.password
  ) {
    throw new Error("SQL connection string is missing required settings");
  }

  return {
    server,
    port: Number(values["server"]?.split(",")[1] || 1433),
    database: values["initial catalog"],
    user: values["user id"],
    password: values.password,
    options: {
      encrypt: true,
      trustServerCertificate: false,
    },
    pool: {
      max: 10,
      min: 0,
      idleTimeoutMillis: 30000,
    },
    connectionTimeout: 30000,
    requestTimeout: 30000,
  };
}

let poolPromise;

async function getPool() {
  if (!poolPromise) {
    poolPromise = new sql.ConnectionPool(getConfig())
      .connect()
      .catch((error) => {
        poolPromise = null;
        throw error;
      });
  }

  return poolPromise;
}

module.exports = {
  sql,
  getPool,
};
