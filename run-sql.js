const db = require("./db");

db.init()
  .then(() => db.runSqlFile())
  .then(() => {
    console.log("Tablas ejecutadas correctamente desde carnetizacion.sql");
    console.log(`Motor de base de datos: ${db.backend.toUpperCase()}`);
    console.log(`SQL: ${db.sqlFile}`);
  })
  .catch((error) => {
    console.error("No se pudieron ejecutar las tablas:", error.message);
    process.exit(1);
  });
