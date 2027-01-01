import http from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { Readable } from 'node:stream';

const root = fileURLToPath(new URL('.', import.meta.url));
const cacheRoot = join(root, '.cache');
const origin = 'https://paris-atlas-street-explorer.openai.chatgpt.site';
const port = Number(process.env.PORT || 3000);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.glb': 'model/gltf-binary',
  '.bin': 'application/octet-stream',
  '.gz': 'application/gzip',
  '.wasm': 'application/wasm',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.ktx2': 'image/ktx2'
};
const compressible = new Set(['text/html', 'text/javascript', 'text/css', 'application/json', 'image/svg+xml']);

function resolvePath(urlPath, base) {
  const clean = normalize(decodeURIComponent(urlPath)).replace(/^[/\\]+/, '');
  const target = join(base, clean || 'index.html');
  if (!target.startsWith(base)) return null;
  return target;
}

function contentType(path, fallback) {
  return fallback || types[extname(path)] || 'application/octet-stream';
}

function send(req, res, status, headers, body) {
  const responseHeaders = { ...headers };
  const type = (responseHeaders['Content-Type'] || '').split(';')[0];
  const acceptsGzip = String(req.headers['accept-encoding'] || '').includes('gzip');
  if (acceptsGzip && compressible.has(type) && body.length > 1024) {
    const compressed = gzipSync(body);
    responseHeaders['Content-Encoding'] = 'gzip';
    responseHeaders['Vary'] = 'Accept-Encoding';
    responseHeaders['Content-Length'] = compressed.length;
    res.writeHead(status, responseHeaders);
    res.end(req.method === 'HEAD' ? undefined : compressed);
    return;
  }
  responseHeaders['Content-Length'] = body.length;
  res.writeHead(status, responseHeaders);
  res.end(req.method === 'HEAD' ? undefined : body);
}

function serveLocal(req, res, path) {
  const body = readFileSync(path);
  send(req, res, 200, {
    'Content-Type': contentType(path),
    'Cache-Control': 'public, max-age=3600'
  }, body);
}

async function proxy(req, res, urlPath) {
  const headers = req.headers.range ? { range: req.headers.range } : {};
  const upstream = await fetch(origin + urlPath, { headers });
  if (req.headers.range) {
    const responseHeaders = {
      'Content-Type': upstream.headers.get('content-type') || contentType(new URL(urlPath, 'http://localhost').pathname),
      'Cache-Control': 'public, max-age=3600'
    };
    const contentLength = upstream.headers.get('content-length');
    const acceptRanges = upstream.headers.get('accept-ranges');
    if (contentLength) responseHeaders['Content-Length'] = contentLength;
    if (acceptRanges) responseHeaders['Accept-Ranges'] = acceptRanges;
    res.writeHead(upstream.status, responseHeaders);
    if (req.method === 'HEAD' || !upstream.body) {
      res.end();
      return;
    }
    Readable.fromWeb(upstream.body).pipe(res);
    return;
  }
  if (!upstream.ok) {
    send(req, res, upstream.status, { 'Content-Type': 'text/plain; charset=utf-8' }, Buffer.from(await upstream.text()));
    return;
  }
  const body = Buffer.from(await upstream.arrayBuffer());
  const pathname = new URL(urlPath, 'http://localhost').pathname;
  const cachePath = resolvePath(pathname, cacheRoot);
  if (cachePath) {
    mkdirSync(dirname(cachePath), { recursive: true });
    writeFileSync(cachePath, body);
  }
  send(req, res, 200, {
    'Content-Type': contentType(pathname, upstream.headers.get('content-type')),
    'Cache-Control': 'public, max-age=3600'
  }, body);
}

const server = http.createServer(async (req, res) => {
  try {
    const parsedUrl = new URL(req.url, 'http://localhost');
    const urlPath = parsedUrl.pathname;
    const proxyPath = urlPath + parsedUrl.search;
    if (urlPath.startsWith('/.cache')) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    const localPath = resolvePath(urlPath, root);
    if (localPath && existsSync(localPath) && statSync(localPath).isFile()) {
      serveLocal(req, res, localPath);
      return;
    }
    if (localPath && existsSync(localPath) && statSync(localPath).isDirectory()) {
      const indexPath = join(localPath, 'index.html');
      if (existsSync(indexPath)) {
        serveLocal(req, res, indexPath);
        return;
      }
    }
    const cachePath = resolvePath(urlPath, cacheRoot);
    if (cachePath && existsSync(cachePath) && statSync(cachePath).isFile()) {
      serveLocal(req, res, cachePath);
      return;
    }
    await proxy(req, res, proxyPath);
  } catch (error) {
    res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(`Resource unavailable: ${error.message}`);
  }
});

server.listen(port, () => {
  console.log(`Paris Atlas léger disponible sur http://localhost:${port}`);
});
