#!/usr/bin/env node
/**
 * Static server for the Piper demo, with the two headers that make the page
 * cross-origin isolated:
 *
 *   Cross-Origin-Opener-Policy: same-origin
 *   Cross-Origin-Embedder-Policy: require-corp
 *
 * Without them there is no SharedArrayBuffer, so onnxruntime silently drops to
 * one thread (the page handles that, it just runs ~3x slower).
 *
 * Run: node server.mjs            (PORT=8080 to change the port)
 *      node server.mjs --open     (also open the browser once listening)
 */
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('.', import.meta.url)).replace(/[\\/]+$/, '');
const BASE_PORT = Number(process.env.PORT ?? 8788);
const PORT_WAS_EXPLICIT = process.env.PORT !== undefined;
const AUTO_OPEN = process.argv.includes('--open');
const MAX_PORT_TRIES = PORT_WAS_EXPLICIT ? 1 : 10;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.onnx': 'application/octet-stream',
  '.data': 'application/octet-stream',
  '.wav': 'audio/wav',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

const ISOLATION_HEADERS = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, { ...ISOLATION_HEADERS, ...headers });
  res.end(body);
}

async function handle(req, res) {
  const start = Date.now();
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    return send(res, 400, 'Bad request', { 'Content-Type': 'text/plain' });
  }

  // resolve inside ROOT and refuse anything that escapes it
  let filePath = normalize(join(ROOT, pathname === '/' ? '/index.html' : pathname));
  if (filePath !== ROOT && !filePath.startsWith(ROOT + sep)) {
    return send(res, 403, 'Forbidden', { 'Content-Type': 'text/plain' });
  }

  try {
    let info = await stat(filePath);
    if (info.isDirectory()) {
      filePath = join(filePath, 'index.html');
      info = await stat(filePath);
    }
    const body = await readFile(filePath);
    send(res, 200, body, {
      'Content-Type': MIME[extname(filePath).toLowerCase()] ?? 'application/octet-stream',
      // dev server: always revalidate so a reload picks up edits
      'Cache-Control': 'no-store',
      'Content-Length': body.length,
    });
  } catch (err) {
    const missing = err.code === 'ENOENT' || err.code === 'ENOTDIR';
    send(res, missing ? 404 : 500, missing ? 'Not found' : 'Server error', {
      'Content-Type': 'text/plain',
    });
  } finally {
    const ms = Date.now() - start;
    if (ms > 50 || /\.(wasm|onnx|js)$/.test(pathname ?? '')) {
      console.log(`${String(res.statusCode).padEnd(3)} ${String(ms).padStart(5)}ms  ${pathname}`);
    }
  }
}

/** Hands the URL to the platform's default browser. */
function openBrowser(url) {
  const [cmd, args] =
    process.platform === 'win32'
      ? ['cmd', ['/c', 'start', '', url]]
      : process.platform === 'darwin'
        ? ['open', [url]]
        : ['xdg-open', [url]];
  try {
    const child = spawn(cmd, args, { detached: true, stdio: 'ignore' });
    child.on('error', () => {});
    child.unref();
  } catch {
    // ignore: the URL is printed either way
  }
}

function listen(port, attempt = 1) {
  const server = createServer(handle);

  server.once('error', (err) => {
    if (err.code === 'EADDRINUSE' && attempt < MAX_PORT_TRIES) {
      console.log(`  Port ${port} is busy, trying ${port + 1}...`);
      listen(port + 1, attempt + 1);
      return;
    }
    if (err.code === 'EADDRINUSE') {
      console.error(`\n  Port ${port} is already in use. Try:  PORT=${port + 1} node server.mjs\n`);
    } else {
      console.error(err);
    }
    process.exit(1);
  });

  server.listen(port, '127.0.0.1', () => {
    const url = `http://localhost:${port}`;
    console.log(`\n  Alba  ->  ${url}`);
    console.log('  Cross-origin isolated (COOP + COEP) - threads available.');
    console.log('  Press Ctrl+C to stop.\n');
    if (AUTO_OPEN) openBrowser(url);
  });

  return server;
}

process.on('SIGINT', () => process.exit(0));
listen(BASE_PORT);
