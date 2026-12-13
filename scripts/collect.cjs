require('@next/env').loadEnvConfig(process.cwd());
const fs = require('node:fs/promises');
const path = require('node:path');
const { update, save, directory } = require('./activity.cjs');
const mongo = require('./mongo.cjs');
const useMongo = Boolean(process.env.MONGODB_URI);
const persist = useMongo ? mongo.save : save;
let state;
async function main() {
  await fs.mkdir(directory, { recursive: true });
  let lock;
  try { lock = await fs.open(path.join(directory, 'collector.lock'), 'wx'); }
  catch { throw new Error('A collector lock exists. Stop the other collector, or remove data/collector.lock if it previously crashed.'); }
  const stop = async () => { if (useMongo) await mongo.release(); await lock.close(); await fs.unlink(path.join(directory, 'collector.lock')); process.exit(); };
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
  if (useMongo) state = await mongo.load();
  else try { state = JSON.parse(await fs.readFile(path.join(directory, 'activity.json'), 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; state = { visits: [], lastCollectedAt: null, error: null }; }
  for (const v of state.visits) if (v.status === 'Active') v.status = 'Collector restarted';
  console.log('Collecting low-altitude activity (< 3,000 ft, 65 NM). Keep Next.js running. Daily files use UTC.');
  async function tick() {
    try {
      const response = await fetch('http://127.0.0.1:3000/api/flights', { signal: AbortSignal.timeout(20000) });
      if (!response.ok) throw new Error(`Flight API HTTP ${response.status}`);
      const snapshot = await response.json();
      if (!Array.isArray(snapshot.flights)) throw new Error('Invalid flight snapshot');
      update(state, snapshot.flights, Date.now());
      await persist(state);
      console.log(`${state.lastCollectedAt}: ${state.visits.length} visits recorded`);
    } catch (error) {
      state.error = useMongo ? 'Collector or database operation failed. Check server configuration and connectivity.' : error.message;
      for (const v of state.visits) if (v.status === 'Active') v.status = 'Tracking gap';
      await persist(state);
      console.error(useMongo ? 'Collector or Atlas operation failed. Check connectivity and configuration.' : error.message);
    }
    setTimeout(tick, 20000);
  }
  await tick();
}
main().catch(error => { console.error(useMongo ? 'Collector or Atlas operation failed. Check connectivity and configuration.' : error.message); process.exitCode = 1; });
