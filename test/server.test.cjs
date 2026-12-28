const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createServer } = require('../server.cjs');

test('the journal policy covers documents, assets and rejected requests', async t => {
  const server = createServer();
  t.after(() => server.close());
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  for (const [route, method, status] of [
    ['/', 'GET', 200], ['/app.js', 'HEAD', 200], ['/server.cjs', 'GET', 404], ['/', 'POST', 404]
  ]) {
    const response = await fetch(origin + route, { method });
    assert.equal(response.status, status);
    const { headers } = response;
    const policy = headers.get('content-security-policy').split('; ');
    for (const directive of ["default-src 'none'", "script-src 'self'", "style-src 'self'",
      "img-src 'self'", "connect-src 'none'", "form-action 'none'", "base-uri 'none'",
      "object-src 'none'", "frame-ancestors 'none'"]) {
      assert.ok(policy.includes(directive), directive);
    }
    assert.equal(headers.get('cache-control'), 'no-store');
    assert.equal(headers.get('referrer-policy'), 'no-referrer');
    assert.equal(headers.get('x-frame-options'), 'DENY');
    assert.equal(headers.get('x-content-type-options'), 'nosniff');
    assert.equal(headers.get('cross-origin-resource-policy'), 'same-origin');
    assert.equal(headers.get('cross-origin-opener-policy'), 'same-origin');
    assert.ok(headers.get('permissions-policy').includes('camera=()'));
    const body = await response.text();
    if (route === '/' && method === 'GET') {
      assert.ok(body.includes('content="' + policy.slice(0, -1).join('; ') + '"'));
    } else {
      assert.equal(body, '');
    }
  }
});
