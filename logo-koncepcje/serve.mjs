import http from "node:http";
import fs from "node:fs";
import path from "node:path";
const dir = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
http.createServer((req, res) => {
  const name = decodeURIComponent((req.url || "/").split("?")[0]).replace(/^\/+/, "") || "koncepcje.html";
  const file = path.join(dir, path.basename(name));
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end("404"); }
    const ext = path.extname(file);
    res.writeHead(200, { "content-type": ext === ".svg" ? "image/svg+xml" : ext === ".png" ? "image/png" : "text/html; charset=utf-8" });
    res.end(data);
  });
}).listen(4321);
