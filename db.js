const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const mysql = require("mysql2/promise");
const config = require("./config");

const ROOT = __dirname;
const SQL_FILE = path.join(ROOT, "carnetizacion.sql");
const SQLITE_FILE = path.join(ROOT, "carnetizacion.db");

let sqlite = null;
let pool = null;

const text = (value) => String(value ?? "");
const sqlValue = (value) => `'${text(value).replace(/'/g, "''")}'`;

function parseJson(value, fallback) {
  try {
    return JSON.parse(value);
  } catch (error) {
    return fallback;
  }
}

async function initMysql() {
  const name = config.mysql.database;
  if (!/^[A-Za-z0-9_]+$/.test(name)) {
    throw new Error("El nombre de la base de datos MySQL solo puede tener letras, números y guion bajo.");
  }
  const base = {
    host: config.mysql.host,
    port: config.mysql.port,
    user: config.mysql.user,
    password: config.mysql.password,
    charset: "utf8mb4"
  };
  const connection = await mysql.createConnection(base);
  try {
    await connection.query(`CREATE DATABASE IF NOT EXISTS \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  } finally {
    await connection.end();
  }

  pool = mysql.createPool({
    ...base,
    database: name,
    waitForConnections: true,
    connectionLimit: 10,
    multipleStatements: true
  });

  await pool.query(`
    CREATE TABLE IF NOT EXISTS companies (
      id VARCHAR(255) PRIMARY KEY,
      name VARCHAR(255),
      ruc VARCHAR(255),
      sector VARCHAR(255),
      email VARCHAR(255),
      color VARCHAR(64),
      design LONGTEXT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id VARCHAR(255) PRIMARY KEY,
      name VARCHAR(255),
      username VARCHAR(255),
      role VARCHAR(64),
      salt VARCHAR(255),
      password_hash VARCHAR(255),
      person_id VARCHAR(255)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS persons (
      id VARCHAR(255) PRIMARY KEY,
      company_id VARCHAR(255),
      card_id VARCHAR(64),
      name VARCHAR(255),
      position VARCHAR(255),
      department VARCHAR(255),
      email VARCHAR(255),
      photo LONGTEXT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS app_meta (
      \`key\` VARCHAR(255) PRIMARY KEY,
      value LONGTEXT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
}

function initSqlite() {
  sqlite = new DatabaseSync(SQLITE_FILE);
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS companies (
      id TEXT PRIMARY KEY, name TEXT, ruc TEXT, sector TEXT, email TEXT, color TEXT, design TEXT
    );
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, name TEXT, username TEXT, role TEXT, salt TEXT, password_hash TEXT, person_id TEXT
    );
    CREATE TABLE IF NOT EXISTS persons (
      id TEXT PRIMARY KEY, company_id TEXT, card_id TEXT, name TEXT, position TEXT, department TEXT, email TEXT, photo TEXT
    );
    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY, value TEXT
    );
  `);
}

async function init() {
  if (config.driver === "mysql") {
    await initMysql();
  } else {
    initSqlite();
  }
  const state = await readState();
  if (!state.users.length && !state.companies.length && !state.persons.length) {
    try {
      await runSqlFile();
    } catch (error) {
      writeSqlDump(await readState());
    }
  }
}

async function readState() {
  let companyRows;
  let userRows;
  let personRows;
  let metaRows;

  if (config.driver === "mysql") {
    [companyRows] = await pool.query("SELECT * FROM companies");
    [userRows] = await pool.query("SELECT * FROM users");
    [personRows] = await pool.query("SELECT * FROM persons");
    [metaRows] = await pool.query("SELECT * FROM app_meta");
  } else {
    companyRows = sqlite.prepare("SELECT * FROM companies").all();
    userRows = sqlite.prepare("SELECT * FROM users").all();
    personRows = sqlite.prepare("SELECT * FROM persons").all();
    metaRows = sqlite.prepare("SELECT * FROM app_meta").all();
  }

  const companies = companyRows.map((row) => ({
    id: row.id,
    name: row.name,
    ruc: row.ruc,
    sector: row.sector,
    email: row.email,
    color: row.color,
    design: parseJson(row.design, {})
  }));
  const users = userRows.map((row) => ({
    id: row.id,
    name: row.name,
    username: row.username,
    role: row.role,
    salt: row.salt,
    passwordHash: row.password_hash,
    personId: row.person_id || null
  }));
  const persons = personRows.map((row) => ({
    id: row.id,
    companyId: row.company_id,
    cardId: row.card_id,
    name: row.name,
    position: row.position,
    department: row.department,
    email: row.email,
    photo: row.photo || null
  }));
  const meta = {};
  metaRows.forEach((row) => {
    meta[row.key] = row.value;
  });
  return { printCount: Number(meta.printCount) || 0, users, companies, persons };
}

async function writeState(data) {
  if (config.driver === "mysql") {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      await connection.query("DELETE FROM persons");
      await connection.query("DELETE FROM users");
      await connection.query("DELETE FROM companies");
      await connection.query("DELETE FROM app_meta");
      for (const company of data.companies || []) {
        await connection.query(
          "INSERT INTO companies (id, name, ruc, sector, email, color, design) VALUES (?, ?, ?, ?, ?, ?, ?)",
          [text(company.id), text(company.name), text(company.ruc), text(company.sector), text(company.email), text(company.color), JSON.stringify(company.design || {})]
        );
      }
      for (const user of data.users || []) {
        await connection.query(
          "INSERT INTO users (id, name, username, role, salt, password_hash, person_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
          [text(user.id), text(user.name), text(user.username), text(user.role), text(user.salt), text(user.passwordHash), text(user.personId)]
        );
      }
      for (const person of data.persons || []) {
        await connection.query(
          "INSERT INTO persons (id, company_id, card_id, name, position, department, email, photo) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
          [text(person.id), text(person.companyId), text(person.cardId), text(person.name), text(person.position), text(person.department), text(person.email), text(person.photo)]
        );
      }
      await connection.query(
        "INSERT INTO app_meta (`key`, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)",
        ["printCount", String(data.printCount || 0)]
      );
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  } else {
    sqlite.exec("BEGIN");
    try {
      sqlite.prepare("DELETE FROM persons").run();
      sqlite.prepare("DELETE FROM users").run();
      sqlite.prepare("DELETE FROM companies").run();
      sqlite.prepare("DELETE FROM app_meta").run();
      for (const company of data.companies || []) {
        sqlite.prepare("INSERT INTO companies (id, name, ruc, sector, email, color, design) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
          text(company.id), text(company.name), text(company.ruc), text(company.sector), text(company.email), text(company.color), JSON.stringify(company.design || {})
        );
      }
      for (const user of data.users || []) {
        sqlite.prepare("INSERT INTO users (id, name, username, role, salt, password_hash, person_id) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
          text(user.id), text(user.name), text(user.username), text(user.role), text(user.salt), text(user.passwordHash), text(user.personId)
        );
      }
      for (const person of data.persons || []) {
        sqlite.prepare("INSERT INTO persons (id, company_id, card_id, name, position, department, email, photo) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(
          text(person.id), text(person.companyId), text(person.cardId), text(person.name), text(person.position), text(person.department), text(person.email), text(person.photo)
        );
      }
      sqlite.prepare("INSERT INTO app_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(
        "printCount", String(data.printCount || 0)
      );
      sqlite.exec("COMMIT");
    } catch (error) {
      sqlite.exec("ROLLBACK");
      throw error;
    }
  }
  writeSqlDump(data);
}

function writeSqlDump(data) {
  const companies = Array.isArray(data?.companies) ? data.companies : [];
  const persons = Array.isArray(data?.persons) ? data.persons : [];
  const users = Array.isArray(data?.users) ? data.users : [];
  const isMysql = config.driver === "mysql";
  const lines = [
    "-- Base de datos de carnetizacion",
    `-- Motor: ${isMysql ? "MySQL" : "SQLite"}`,
    "-- Generada automaticamente por el servidor",
    ""
  ];

  if (!isMysql) lines.push("PRAGMA foreign_keys = OFF;", "");

  if (isMysql) {
    lines.push(
      "CREATE TABLE IF NOT EXISTS companies (id VARCHAR(255) PRIMARY KEY, name VARCHAR(255), ruc VARCHAR(255), sector VARCHAR(255), email VARCHAR(255), color VARCHAR(64), design LONGTEXT) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;",
      "CREATE TABLE IF NOT EXISTS users (id VARCHAR(255) PRIMARY KEY, name VARCHAR(255), username VARCHAR(255), role VARCHAR(64), salt VARCHAR(255), password_hash VARCHAR(255), person_id VARCHAR(255)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;",
      "CREATE TABLE IF NOT EXISTS persons (id VARCHAR(255) PRIMARY KEY, company_id VARCHAR(255), card_id VARCHAR(64), name VARCHAR(255), position VARCHAR(255), department VARCHAR(255), email VARCHAR(255), photo LONGTEXT) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;",
      "CREATE TABLE IF NOT EXISTS app_meta (`key` VARCHAR(255) PRIMARY KEY, value LONGTEXT) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;",
      ""
    );
  } else {
    lines.push(
      "CREATE TABLE IF NOT EXISTS companies (id TEXT PRIMARY KEY, name TEXT, ruc TEXT, sector TEXT, email TEXT, color TEXT, design TEXT);",
      "CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT, username TEXT, role TEXT, salt TEXT, password_hash TEXT, person_id TEXT);",
      "CREATE TABLE IF NOT EXISTS persons (id TEXT PRIMARY KEY, company_id TEXT, card_id TEXT, name TEXT, position TEXT, department TEXT, email TEXT, photo TEXT);",
      "CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT);",
      ""
    );
  }

  lines.push(
    "DELETE FROM persons;",
    "DELETE FROM users;",
    "DELETE FROM companies;",
    "DELETE FROM app_meta;",
    ""
  );

  companies.forEach((company) => {
    lines.push(`INSERT INTO companies (id, name, ruc, sector, email, color, design) VALUES (${[
      sqlValue(company.id), sqlValue(company.name), sqlValue(company.ruc), sqlValue(company.sector),
      sqlValue(company.email), sqlValue(company.color), sqlValue(JSON.stringify(company.design || {}))
    ].join(", ")});`);
  });

  users.forEach((user) => {
    lines.push(`INSERT INTO users (id, name, username, role, salt, password_hash, person_id) VALUES (${[
      sqlValue(user.id), sqlValue(user.name), sqlValue(user.username), sqlValue(user.role),
      sqlValue(user.salt), sqlValue(user.passwordHash), sqlValue(user.personId)
    ].join(", ")});`);
  });

  persons.forEach((person) => {
    lines.push(`INSERT INTO persons (id, company_id, card_id, name, position, department, email, photo) VALUES (${[
      sqlValue(person.id), sqlValue(person.companyId), sqlValue(person.cardId), sqlValue(person.name),
      sqlValue(person.position), sqlValue(person.department), sqlValue(person.email), sqlValue(person.photo)
    ].join(", ")});`);
  });

  lines.push(`INSERT INTO app_meta (\`key\`, value) VALUES ('printCount', ${sqlValue(data?.printCount || 0)});`);
  if (!isMysql) lines.push("", "PRAGMA foreign_keys = ON;");
  lines.push("");
  fs.writeFileSync(SQL_FILE, lines.join("\n"), "utf8");
}

async function runSqlFile() {
  if (!fs.existsSync(SQL_FILE)) {
    writeSqlDump(await readState());
    return;
  }
  const sql = fs.readFileSync(SQL_FILE, "utf8");
  if (config.driver === "mysql") {
    await pool.query(sql);
  } else {
    sqlite.exec(sql);
  }
}

module.exports = {
  init,
  readState,
  writeState,
  runSqlFile,
  writeSqlDump,
  backend: config.driver,
  sqlFile: SQL_FILE
};
