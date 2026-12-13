const { MongoClient } = require('mongodb');
const { randomUUID } = require('node:crypto');
let connection;
let mongoClient;
async function database() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_NOT_CONFIGURED');
  if (!connection) {
    const client = new MongoClient(process.env.MONGODB_URI, { maxPoolSize: 5, serverSelectionTimeoutMS: 10000 });
    mongoClient = client;
    connection = client.connect().then(() => client.db(process.env.MONGODB_DB || 'rabat_monitor')).catch(async error => { connection = undefined; await client.close(); throw error; });
  }
  return connection;
}
const owner = randomUUID();
async function acquire() {
  const db = await database();
  try {
    const lock = await db.collection('collector_locks').findOneAndUpdate({ _id: 'activity', $or: [{ owner }, { expiresAt: { $lte: new Date() } }] }, { $set: { owner, expiresAt: new Date(Date.now() + 120000) } }, { upsert: true, returnDocument: 'after' });
    if (!lock || lock.owner !== owner) throw new Error('COLLECTOR_ALREADY_RUNNING');
  } catch (error) { if (error.code === 11000) throw new Error('COLLECTOR_ALREADY_RUNNING'); throw error; }
}
async function load() {
  await acquire();
  const db = await database();
  await db.collection('visits').createIndex({ day: 1, firstObserved: 1 });
  const day = new Date().toISOString().slice(0, 10);
  const visits = await db.collection('visits').find({ $or: [{ day }, { status: 'Active' }] }, { projection: { _id: 0 } }).toArray();
  return { visits, lastCollectedAt: null, error: null };
}
async function save(state) {
  await acquire();
  const db = await database();
  // Transaction fences the writer lease and commits visits and heartbeat together.
  const session = mongoClient.startSession();
  try {
    await session.withTransaction(async () => {
      const lock = await db.collection('collector_locks').updateOne({ _id: 'activity', owner, expiresAt: { $gt: new Date() } }, { $set: { expiresAt: new Date(Date.now() + 120000) } }, { session });
      if (!lock.matchedCount) throw new Error('COLLECTOR_LEASE_LOST');
      if (state.visits.length) await db.collection('visits').bulkWrite(state.visits.map(v => ({ replaceOne: { filter: { _id: v.id }, replacement: { ...v, _id: v.id }, upsert: true } })), { session });
      await db.collection('collector_status').updateOne({ _id: 'activity' }, { $set: { lastCollectedAt: state.lastCollectedAt, error: state.error } }, { upsert: true, session });
    });
  } finally { await session.endSession(); }
}
async function read(day) {
  const db = await database();
  const [visits, status] = await Promise.all([
    db.collection('visits').find({ day }, { projection: { _id: 0 } }).sort({ firstObserved: 1 }).toArray(),
    db.collection('collector_status').findOne({ _id: 'activity' }, { projection: { _id: 0 } }),
  ]);
  return { visits, lastCollectedAt: status?.lastCollectedAt ?? null, error: status?.error ?? (status ? null : 'Atlas connected. Start npm run collect to record observations.') };
}
async function release() { const db = await database(); await db.collection('collector_locks').deleteOne({ _id: 'activity', owner }); }
module.exports = { database, load, save, read, release };
