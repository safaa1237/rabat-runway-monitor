import { read as readMongo } from '@/scripts/mongo.cjs';
import { csv } from '@/scripts/activity.cjs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'no-store' };
  if (process.env.VERCEL && !process.env.MONGODB_URI) return Response.json({ visits: [], error: 'Local file recording is available only on the local server. Durable storage is needed on Vercel.' }, { headers });
  const url = new URL(request.url);
  const day = url.searchParams.get('day') ?? new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return Response.json({ error: 'Invalid day' }, { status: 400 });
  try {
    if (process.env.MONGODB_URI) {
      const state = await readMongo(day);
      if (url.searchParams.get('format') === 'csv') return new Response(csv(state.visits), { headers: { ...headers, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="activity-${day}.csv"` } });
      return Response.json({ ...state, storage: 'mongodb' }, { headers });
    }
    if (url.searchParams.get('format') === 'csv') {
      const file = await readFile(path.join(process.cwd(), 'data', `activity-${day}.csv`), 'utf8');
      return new Response(file, { headers: { ...headers, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="activity-${day}.csv"` } });
    }
    const state = JSON.parse(await readFile(path.join(process.cwd(), 'data', 'activity.json'), 'utf8'));
    return Response.json({ ...state, visits: state.visits.filter((v: { day: string }) => v.day === day) }, { headers });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return Response.json({ visits: [], lastCollectedAt: null, error: 'No records yet. Start npm run collect in a separate terminal.' }, { status: url.searchParams.get('format') === 'csv' ? 404 : 200, headers });
    return Response.json({ error: process.env.MONGODB_URI ? 'Unable to connect to Atlas. Check server credentials and Atlas network access.' : 'Unable to read local activity file.' }, { status: 500, headers });
  }
}
