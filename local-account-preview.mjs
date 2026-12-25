// Passwords use the existing account hasher. Only private operator provisioning may
// change verified_email or lifetime. No client endpoint accepts either field.
export const localSub = (id) => /^user_L[0-9a-f]{24}$/.test(String(id || '').replace(/^ck:/, ''));
const loopback = (origin) => { try { return ['localhost','127.0.0.1','[::1]'].includes(new URL(origin).hostname); } catch { return false; } };
export function previewEnabled(env) {
  if (env.CK_LOCAL_ACCOUNTS !== 'staging' || !env.SITE_ORIGIN) return false;
  // Explicit staging origin, not a Host header. Do not switch on at a production origin.
  try {
    const u = new URL(env.SITE_ORIGIN);
    return !env.SITE_ORIGIN.includes(',') && !['court-kingz.com','www.court-kingz.com','bla-members-backup.onrender.com'].includes(u.hostname)
      && (loopback(u.origin) || u.protocol === 'https:');
  } catch { return false; }
}
const ddl = `CREATE TABLE IF NOT EXISTS ck_local_preview_accounts (
  id text PRIMARY KEY, handle_key text NOT NULL UNIQUE, display_name text NOT NULL, password_hash text NOT NULL,
  verified_email text, lifetime integer NOT NULL DEFAULT 0 CHECK(lifetime IN (0,1)),
  CHECK(lifetime = 0 OR (verified_email IS NOT NULL AND length(verified_email)>0))
)`;
export async function makeStore({env, pgQuery}) {
  if (!previewEnabled(env)) throw new Error('disabled');
  if (env.DATABASE_URL && !env.CK_LOCAL_SQLITE_TEST) {
    const query = async (sql,args=[]) => { const rows=await pgQuery(sql,args); if (!Array.isArray(rows)) throw new Error('store unavailable'); return rows; };
    await query(ddl);
    return {
      create: async (id,key,name,hash) => (await query('INSERT INTO ck_local_preview_accounts (id,handle_key,display_name,password_hash) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id',[id,key,name,hash])).length===1,
      byKey: async key => (await query('SELECT id,handle_key,display_name,password_hash,verified_email,lifetime FROM ck_local_preview_accounts WHERE handle_key=$1',[key]))[0],
      byId: async id => (await query('SELECT id,handle_key,display_name,verified_email,lifetime FROM ck_local_preview_accounts WHERE id=$1',[id]))[0],
    };
  }
  // Isolated disposable tests only; never degrade a real deployment to RAM or SQLite.
  if (env.NODE_ENV !== 'test' || !loopback(env.SITE_ORIGIN) || !env.CK_LOCAL_SQLITE_TEST || env.DATABASE_URL) throw new Error('staging database required');
  const {DatabaseSync} = await import('node:sqlite');
  const db = new DatabaseSync(env.CK_LOCAL_SQLITE_TEST); db.exec(ddl);
  return {
    create: async (id,key,name,hash) => !!db.prepare('INSERT INTO ck_local_preview_accounts(id,handle_key,display_name,password_hash) VALUES(?,?,?,?) ON CONFLICT DO NOTHING').run(id,key,name,hash).changes,
    byKey: async key => db.prepare('SELECT * FROM ck_local_preview_accounts WHERE handle_key=?').get(key),
    byId: async id => db.prepare('SELECT id,handle_key,display_name,verified_email,lifetime FROM ck_local_preview_accounts WHERE id=?').get(id),
  };
}
