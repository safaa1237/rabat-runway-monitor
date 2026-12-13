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
const row = { hex: 'abc123', flight: ' TEST ', lat: airport.AIRPORT.latitude, lon: airport.AIRPORT.longitude, alt_baro: 6000, baro_rate: -500, gs: 194, track: 90, r: 'CN-TEST', seen_pos: 2 };
const normalized = flights.normalizeFlights([row, { ...row, lat: 0 }, { ...row, lat: null }, null], 1700000000000);
assert.equal(normalized.length, 1);
assert.equal(normalized[0].verticalSpeed, -500);
assert.equal(normalized[0].altitude, 6000);
assert.equal(normalized[0].speed, 194);
assert.equal(normalized[0].callsign, 'TEST');
assert.equal(normalized[0].registration, 'CN-TEST');
assert.equal(normalized[0].observedAt, '2023-11-14T22:13:18.000Z');
assert.equal(flights.flightStatus(-1), 'Descending');
assert.equal(flights.flightStatus(1), 'Climbing');
assert.equal(flights.flightStatus(0), 'Level');
assert.equal(flights.flightStatus(null), 'Unknown');
assert.equal(flights.normalizeFlights([{ ...row, baro_rate: 0, geom_rate: 30 }])[0].verticalSpeed, 0);
assert.equal(flights.normalizeFlights([{ ...row, baro_rate: null, geom_rate: 30 }])[0].verticalSpeed, 30);
assert.equal(flights.normalizeFlights([{ ...row, alt_baro: 'ground' }])[0].altitude, 0);
assert.equal(flights.normalizeFlights([{ ...row, lat: airport.AIRPORT.latitude + 65.2 / 60 }]).length, 0);
(async () => {
  let requests = 0;
  const imports = { '@/lib/flights': flights, '@/lib/airport': airport };
  const route = load('app/api/flights/route.ts', imports, { fetch: async url => { requests++; assert.ok(url.includes('/dist/65')); return Response.json({ ac: [row] }); } });
  const results = await Promise.all([route.GET(), route.GET(), route.GET()]);
  assert.equal(requests, 1);
  assert.equal((await results[0].json()).flights.length, 1);
  await route.GET(); assert.equal(requests, 1);
  const empty = load('app/api/flights/route.ts', imports, { fetch: async () => Response.json({ ac: [] }) });
  assert.equal((await (await empty.GET()).json()).flights.length, 0);
  const limited = load('app/api/flights/route.ts', imports, { fetch: async () => new Response('private details', { status: 429, headers: { 'Retry-After': '120' } }) });
  const response = await limited.GET(); assert.equal(response.status, 429); assert.ok(Number(response.headers.get('Retry-After')) >= 119);
  assert.ok(!(await response.text()).includes('private details'));
  console.log('Passed: adsb.fi normalization, radius, units, colors, empty feed, coalescing, caching and rate-limit handling.');
})().catch(error => { console.error(error); process.exitCode = 1; });

assert.equal(flights.flightColorClass({ altitude: 5999, verticalSpeed: -100 }), 'descending');
assert.equal(flights.flightColorClass({ altitude: 6000, verticalSpeed: -100 }), '');
assert.equal(flights.flightColorClass({ altitude: null, verticalSpeed: -100 }), '');
assert.equal(flights.flightColorClass({ altitude: 7000, verticalSpeed: 100 }), 'climbing');
