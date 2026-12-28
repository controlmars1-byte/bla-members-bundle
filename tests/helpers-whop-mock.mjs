// Loaded before the server in tests only: answers for api.whop.com from a file, so no real account or key is ever used.
import { readFileSync } from 'node:fs';
const real = globalThis.fetch, file = process.env.TEST_WHOP_ROWS;
globalThis.fetch = async (url, init) => {
  const u = new URL(String(url?.url ?? url)); if (u.hostname !== 'api.whop.com') return real(url, init);
  const { rows, down } = JSON.parse(readFileSync(file, 'utf8')), json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
  if (down) return json({ error: 'unavailable' }, 503);
  const user = /\/users\/([^/]+)(\/access)?/.exec(u.pathname);
  if (user) { const row = rows.find((r) => r.user_id === decodeURIComponent(user[1])); return user[2] ? json({ has_access: !!row }) : json(row ? { id: row.user_id, email: row.mail } : {}); }
  if (u.pathname.endsWith('/members')) return json({ data: rows.filter((r) => !u.searchParams.get('email') || r.mail === u.searchParams.get('email')).map((r) => ({ user_id: r.user_id, email: r.mail })) });
  const plan = u.searchParams.get('plan_id'); return json({ data: rows.filter((r) => !plan || r.plan_id === plan).map(({ mail, ...r }) => r) });
};
