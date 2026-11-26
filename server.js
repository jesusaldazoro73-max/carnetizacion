const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const db = require("./db");

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 3000;
const MAX_BODY = 40 * 1024 * 1024;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".sql": "application/sql; charset=utf-8"
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body)
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error("La solicitud es demasiado grande."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  if (url.pathname === "/api/db") {
    if (req.method === "GET") {
      try {
        sendJson(res, 200, { data: await db.readState() });
      } catch (error) {
        sendJson(res, 500, { error: error.message });
      }
      return;
    }

    if (req.method === "POST") {
      try {
        const payload = JSON.parse(await readBody(req));
        const data = payload && payload.data ? payload.data : payload;
        if (!data || !Array.isArray(data.companies) || !Array.isArray(data.persons)) {
          sendJson(res, 400, { error: "Datos inválidos." });
          return;
        }
        await db.writeState(data);
        sendJson(res, 200, { ok: true });
      } catch (error) {
        sendJson(res, 500, { error: error.message });
      }
      return;
    }

    sendJson(res, 405, { error: "Método no permitido." });
    return;
  }

  if (url.pathname === "/api/sql/run" && req.method === "POST") {
    try {
      await db.runSqlFile();
      sendJson(res, 200, { ok: true, data: await db.readState() });
    } catch (error) {
      sendJson(res, 500, { error: error.message });
    }
    return;
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    sendJson(res, 405, { error: "Método no permitido." });
    return;
  }

  const pathname = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
  const filePath = path.resolve(ROOT, `.${pathname}`);
  if (!filePath.startsWith(ROOT + path.sep)) {
    sendJson(res, 403, { error: "Acceso denegado." });
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      sendJson(res, 404, { error: "Archivo no encontrado." });
      return;
    }
    res.writeHead(200, {
      "Content-Type": MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream",
      "Content-Length": content.length
    });
    res.end(req.method === "HEAD" ? undefined : content);
  });
});

db.init()
  .then(() => {
    server.listen(PORT, () => {
      console.log(`Carnetización listo en http://localhost:${PORT}`);
      console.log(`Motor de base de datos: ${db.backend.toUpperCase()}`);
      console.log(`SQL: ${db.sqlFile}`);
    });
  })
  .catch((error) => {
    console.error("No se pudo conectar a la base de datos:", error.message);
    process.exit(1);
  });
