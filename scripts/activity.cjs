const fs = require('node:fs/promises');
const path = require('node:path');
const directory = path.join(process.cwd(), 'data');
function update(state, flights, now) {
  const day = new Date(now).toISOString().slice(0, 10);
  const active = new Set();
  for (const f of flights) {
    const observed = Date.parse(f.observedAt);
    if (f.altitude === null || f.altitude >= 3000 || f.distanceNm > 65 || !Number.isFinite(observed) || now - observed > 60000 || observed > now + 5000) continue;
    if (!Number.isFinite(f.speed) || f.speed <= 0) {
      const stopped = state.visits.find(v => v.aircraft === f.id && v.status === 'Active');
      if (stopped && observed > Date.parse(stopped.lastObserved)) {
        const gap = observed - Date.parse(stopped.lastObserved);
        if (f.speed === 0 && gap <= 60000) {
          stopped.estimatedSeconds += gap / 1000;
          stopped.lastObserved = f.observedAt;
          Object.assign(stopped, { speedKt: 0, altitudeFt: f.altitude, latitude: f.latitude, longitude: f.longitude, distanceNm: f.distanceNm });
          stopped.status = 'Stopped (0 kt)';
        } else stopped.status = 'Tracking gap / speed unavailable';
      }
      continue;
    }
    active.add(f.id);
    let visit = state.visits.find(v => v.aircraft === f.id && v.status === 'Active');
    if (visit && (visit.day !== day || observed - Date.parse(visit.lastObserved) > 60000)) { visit.status = 'Tracking gap'; visit = null; }
    if (!visit && !(Number.isFinite(f.verticalSpeed) && f.verticalSpeed < 0)) continue;
    if (!visit) {
      visit = { id: `${f.id}-${observed}`, day, aircraft: f.id, callsign: f.callsign, registration: f.registration, firstObserved: f.observedAt, lastObserved: f.observedAt, estimatedSeconds: 0, status: 'Active', altitudeFt: f.altitude, speedKt: f.speed, latitude: f.latitude, longitude: f.longitude, distanceNm: f.distanceNm };
      state.visits.push(visit);
    } else if (observed > Date.parse(visit.lastObserved)) {
      visit.estimatedSeconds += (observed - Date.parse(visit.lastObserved)) / 1000;
      visit.lastObserved = f.observedAt;
    }
    Object.assign(visit, { callsign: f.callsign, registration: f.registration, altitudeFt: f.altitude, speedKt: f.speed, latitude: f.latitude, longitude: f.longitude, distanceNm: f.distanceNm });
  }
  for (const v of state.visits) if (v.status === 'Active' && !active.has(v.aircraft)) v.status = 'Signal lost / rule no longer met';
  state.lastCollectedAt = new Date(now).toISOString();
  state.error = null;
  return state;
}
const columns = ['day','aircraft','callsign','registration','firstObserved','lastObserved','estimatedSeconds','status','altitudeFt','speedKt','latitude','longitude','distanceNm'];
function csv(visits) {
  const cell = value => { let s = String(value ?? ''); if (/^[=+@\-\t\r]/.test(s)) s = "'" + s; return '"' + s.replaceAll('"', '""') + '"'; };
  return '\uFEFF' + columns.join(',') + '\r\n' + visits.map(v => columns.map(c => cell(v[c])).join(',')).join('\r\n');
}
async function save(state) {
  await fs.mkdir(directory, { recursive: true });
  await fs.writeFile(path.join(directory, 'activity.json.tmp'), JSON.stringify(state, null, 2));
  await fs.rename(path.join(directory, 'activity.json.tmp'), path.join(directory, 'activity.json'));
  for (const day of new Set([new Date().toISOString().slice(0, 10), ...state.visits.map(v => v.day)])) {
    const target = path.join(directory, `activity-${day}.csv`);
    await fs.writeFile(target + '.tmp', csv(state.visits.filter(v => v.day === day)));
    await fs.rename(target + '.tmp', target);
  }
}
module.exports = { update, csv, save, directory };
