// Serve only the application files and only on loopback. No journal data is handled here.
const http = require('node:http');
const { readFile } = require('node:fs/promises');
const path = require('node:path');

const assets = new Map([
  ['/index.html', 'text/html'], ['/style.css', 'text/css'], ['/mark.svg', 'image/svg+xml'],
  ...['health', 'workout', 'recipes', 'demo', 'app'].map(name => ['/' + name + '.js', 'text/javascript'])
]);

http.createServer(async (request, response) => {
  const route = request.url === '/' ? '/index.html' : request.url;
  if (!assets.has(route) || !['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(404).end();
    return;
  }
  try {
    const contents = await readFile(path.join(__dirname, 'app', route.slice(1)));
    response.writeHead(200, {
      'Content-Type': assets.get(route) + '; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer'
    });
    response.end(contents);
  } catch {
    response.writeHead(500).end();
  }
}).listen(4173, '127.0.0.1', () => console.log('Open http://127.0.0.1:4173'));
