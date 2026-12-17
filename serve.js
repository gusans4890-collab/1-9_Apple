// ApplePark360 로컬 서버: node serve.js → http://localhost:8360
const http = require("http"), fs = require("fs"), path = require("path");
const root = __dirname, port = Number(process.env.PORT) || 8360;
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".glb": "model/gltf-binary", ".bin": "application/octet-stream", ".jpg": "image/jpeg", ".png": "image/png" };
http.createServer((req, res) => {
  let f = path.normalize(path.join(root, decodeURIComponent(req.url.split("?")[0])));
  if (f !== root && !f.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
  if (f === root || f.endsWith(path.sep)) f = path.join(f, "index.html");
  fs.readFile(f, (e, d) => {
    if (e) { res.writeHead(404); return res.end("not found"); }
    res.writeHead(200, { "Content-Type": types[path.extname(f).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-cache" }); res.end(d);
  });
}).listen(port, "127.0.0.1", () => console.log("ApplePark360 → http://localhost:" + port));
