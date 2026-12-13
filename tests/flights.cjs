const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');
function load(path, imports = {}, globals = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports, require: name => imports[name], process: { env: {} }, Error, Response, URL, URLSearchParams, AbortSignal, ...globals });
  return exports;
}
const airport = load('lib/airport.ts');
const flights = load('lib/flights.ts', { './airport': airport });
assert.equal(flights.distanceNm(airport.AIRPORT.latitude, airport.AIRPORT.longitude), 0);
const row = ['abc123', ' TEST ', 'Morocco', 1700000000, 1700000000, airport.AIRPORT.longitude, airport.AIRPORT.latitude, 1828.8, false, 100, 90, -2.54];
const normalized = flights.normalizeFlights([row, Object.assign([...row], { 6: 0 }), Object.assign([...row], { 6: null }), Object.assign([...row], { 6: '34' }), null]);
assert.equal(normalized.length, 1);
assert.equal(normalized[0].verticalSpeed, -500);
assert.equal(normalized[0].altitude, 6000);
assert.equal(normalized[0].speed, 194);
assert.equal(normalized[0].callsign, 'TEST');
assert.equal(flights.flightStatus(-1), 'Descending');
assert.equal(flights.flightStatus(1), 'Climbing');
assert.equal(flights.flightStatus(0), 'Level');
assert.equal(flights.flightStatus(null), 'Unknown');
assert.equal(flights.normalizeFlights([Object.assign([...row], { 11: null })])[0].verticalSpeed, null);
assert.equal(flights.normalizeFlights([Object.assign([...row], { 6: airport.AIRPORT.latitude + 65.2 / 60 })]).length, 0);
assert.equal(flights.normalizeFlights([Object.assign([...row], { 6: airport.AIRPORT.latitude + 64.8 / 60 })]).length, 1);
(async () => {
  const anonymous = load('app/api/flights/route.ts', { '@/lib/flights': flights }, { fetch: async (url, options) => { assert.equal(options.headers.Authorization, undefined); return Response.json({ states: null }); } });
  const empty = await (await anonymous.GET()).json();
  assert.equal(empty.flights.length, 0);
  assert.equal(empty.access, 'anonymous');
  // Anonymous access is supported without secrets.

  let requests = 0;
  const route = load('app/api/flights/route.ts', { '@/lib/flights': flights }, { process: { env: { OPENSKY_CLIENT_ID: 'test-id', OPENSKY_CLIENT_SECRET: 'test-secret' } }, fetch: async (url, options) => {
    if (typeof url === 'string' && url.includes('/token')) return Response.json({ access_token: 'test-token', expires_in: 1800 });
    requests++;
    assert.equal(url.hostname, 'opensky-network.org');
    assert.equal(options.headers.Authorization, 'Bearer test-token');
    assert.equal(url.searchParams.get('lamax'), flights.flightBounds().split(',')[0]);
    return Response.json({ states: [row] });
  } });
  const results = await Promise.all([route.GET(), route.GET(), route.GET()]);
  assert.equal(requests, 1);
  assert.equal((await results[0].json()).flights.length, 1);
  await route.GET();
  assert.equal(requests, 1);
  const failed = load('app/api/flights/route.ts', { '@/lib/flights': flights }, { process: { env: { OPENSKY_CLIENT_ID: 'test-id', OPENSKY_CLIENT_SECRET: 'test-secret' } }, fetch: async () => new Response('private details', { status: 401 }) });
  const response = await failed.GET();
  assert.equal(response.status, 502);
  assert.ok(!(await response.text()).includes('private details'));
  const timeoutRoute = load('app/api/flights/route.ts', { '@/lib/flights': flights }, { console: { warn() {} }, fetch: async () => { const error = new Error('secret upstream details'); error.name = 'TimeoutError'; throw error; } });
  const timedOut = await timeoutRoute.GET();
  assert.equal(timedOut.status, 504);
  assert.equal((await timedOut.json()).code, 'OPENSKY_TIMEOUT');
  const forbidden = load('app/api/flights/route.ts', { '@/lib/flights': flights }, { fetch: async () => new Response('private response', { status: 403 }) });
  const denied = await forbidden.GET();
  assert.equal((await denied.json()).code, 'OPENSKY_ACCESS_DENIED');
  console.log('Passed: radius filtering, validation, colors, anonymous access, request coalescing, caching, sanitized upstream failure.');
})().catch(error => { console.error(error); process.exitCode = 1; });
