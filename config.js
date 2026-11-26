const fs = require("node:fs");
const path = require("node:path");

const envPath = path.join(__dirname, ".env");
if (fs.existsSync(envPath)) {
  fs.readFileSync(envPath, "utf8").split(/\r?\n/).forEach((line) => {
    const match = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!match || process.env[match[1]]) return;
    const value = match[2].replace(/^["']|["']$/g, "");
    process.env[match[1]] = value;
  });
}

const mysqlHost = process.env.MYSQL_HOST;

module.exports = {
  driver: String(process.env.DB_DRIVER || (mysqlHost ? "mysql" : "sqlite")).toLowerCase(),
  mysql: {
    host: mysqlHost || "localhost",
    port: Number(process.env.MYSQL_PORT) || 3306,
    user: process.env.MYSQL_USER || "root",
    password: process.env.MYSQL_PASSWORD || "",
    database: process.env.MYSQL_DATABASE || "carnetizacion"
  }
};
