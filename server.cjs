// Serve only the application files and only on loopback. No journal data is handled here.
const http = require('node:http');
const { readFileSync } = require('node:fs');
const { readFile } = require('node:fs/promises');
const path = require('node:path');

const assets = new Map([
  ['/index.html', 'text/html'], ['/style.css', 'text/css'], ['/mark.svg', 'image/svg+xml'],
  ...['health', 'workout', 'recipes', 'demo', 'app'].map(name => ['/' + name + '.js', 'text/javascript'])
]);

// Keep the standalone HTML policy when serving over HTTP. Only a response
// header can restrict the sites allowed to embed this page.
const index = readFileSync(path.join(__dirname, 'app/index.html'), 'utf8');
const policy = index.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/i);
if (!policy) throw new Error('Missing Content-Security-Policy in app/index.html');
const headers = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy': policy[1] + "; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()'
};

async function serve(request, response) {
  for (const [key, value] of Object.entries(headers)) response.setHeader(key, value);
  const route = request.url === '/' ? '/index.html' : request.url;
  if (!assets.has(route) || !['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(404).end();
    return;
  }
  try {
    const contents = await readFile(path.join(__dirname, 'app', route.slice(1)));
    response.setHeader('Content-Type', assets.get(route) + '; charset=utf-8');
    response.end(contents);
  } catch {
    response.writeHead(500).end();
  }
}

function createServer() {
  return http.createServer(serve);
}
module.exports = { createServer };

if (require.main === module) {
  createServer().listen(4173, '127.0.0.1', () => console.log('Open http://127.0.0.1:4173'));
}
