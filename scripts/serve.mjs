// Local preview that routes requests through the same CloudFront function as
// production. Usage: node scripts/serve.mjs [port]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { loadHandler, resolve } from './routing.mjs';

const port = Number(process.argv[2] || process.env.PORT || 8080);
const handler = loadHandler();
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain', '.xml': 'application/xml',
};

http.createServer((req, res) => {
  // Treat localhost as the apex; send Host: www.duckey.app to test that redirect.
  const host = req.headers.host?.startsWith('www.duckey.app') ? 'www.duckey.app' : 'duckey.app';
  const r = resolve(handler, req.url, host);
  if (r.location) {
    res.writeHead(r.status, { location: r.location });
    return res.end();
  }
  res.writeHead(r.status, { 'content-type': TYPES[path.extname(r.file)] || 'application/octet-stream' });
  fs.createReadStream(r.file).pipe(res);
}).listen(port, () => console.log(`Duckey site on http://localhost:${port}`));
