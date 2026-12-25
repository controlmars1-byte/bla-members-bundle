// Owner-approved removal of named accounts. The list lives in the CK_RETIRED_ACCOUNTS setting, never in this file:
//   "<account id>=<start of its login name>;..."  An id only counts when the login name matches too.
// CK_RETIRE_MODE=delete removes them. Anything else only prints the plan.
const KEEP = ['admin/audit', 'ladder/house', 'ladder/official', 'ladder/official-overrides']; // security log, coin totals, AI Tiffany official ladder
export const OWNER_EMAIL = 'controlmars1@gmail.com';
export const OWNER_DISPLAY = 'Court King';
export const PURGE_MARKER = 'admin/owner-only-accounts-v1';
export const PASSWORD_MARKER = 'admin/owner-password-once-v1';
// Salted scrypt hash only. The matching secret is never stored here.
export const OWNER_PASSWORD_HASH = 'scrypt$16384$8$1$pOU2-0AF7008W7qlTj4gvA$mI24b250pa--X_KwrJyWPvCG5-rBt0nnqFsnsAYOhX8Kd5B5GmBDl7RWmkUb365GNWw-KWvLdIJJW6KT4_p3uw';
export const LAPSED_KEY = 'admin/lapsed-members';
export const isOwnerEmail = (email) => String(email || '').trim().toLowerCase() === OWNER_EMAIL;
export const findOwner = (users) => [...users].find((u) => u && isOwnerEmail(u.email)) || null;
export const keepOfficialKey = (key) => KEEP.includes(key) || String(key || '').startsWith('tiffany/') || String(key || '').startsWith('ladder/official');
export function isTopGunAccount(user) {
  const blob = [user && user.email, user && user.username, user && user.displayName, user && user.user].map((v) => String(v || '').toLowerCase().replace(/[^a-z0-9]/g, '')).join(' ');
  return blob.includes('topgun');
}
export function keepAccount(user) {
  return !!(user && (isOwnerEmail(user.email) || isTopGunAccount(user)));
}
export function parseRetired(raw) {
  return String(raw || '').split(';').map(s => s.trim()).filter(Boolean).map(s => {
    const [id, name] = s.split('=').map(x => (x || '').trim());
    return /^user_[A-Za-z0-9]{6,64}$/.test(id) && name && name.length >= 4 ? { id, name: name.toLowerCase() } : null;
  }).filter(Boolean);
}
const nameFits = (r, u) => [u.email, u.username, u.displayName, u.user].some(v => String(v || '').toLowerCase().startsWith(r.name));
export const isRetired = (list, id, u) => list.some(r => r.id === id && nameFits(r, u));
const hits = (v, id) => typeof v === 'string' && (v === id || v.replace(/^[a-z]+:/, '') === id);
const ownKey = (key, id) => key.split('/').some(part => hits(part, id));
// Takes one account out of a shared record: list entries, rows that belong to it, and its named slots.
export function scrub(v, id) {
  if (Array.isArray(v)) return v.filter(x => !hits(x, id) && !(x && typeof x === 'object' && ['uid', 'id', 'userId', 'by'].some(k => hits(x[k], id)))).map(x => scrub(x, id));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k, x]) => !hits(k, id) && !(['target'].includes(k) ? false : hits(x, id))).map(([k, x]) => [k, k === 'target' && hits(x, id) ? null : scrub(x, id)]));
  return v;
}
// entries: every saved [key, value]. Returns what would go, what would be edited, and what blocks it.
export function planRemoval(r, user, entries, isOwner, opts = {}) {
  const plan = { id: r.id, ok: true, why: null, drop: [], edit: [], kept: [] };
  if (user && !nameFits(r, user)) return { ...plan, ok: false, why: 'login name does not match' };
  if (isOwner) return { ...plan, ok: false, why: 'admin account' };
  for (const [key, value] of entries) {
    if (keepOfficialKey(key)) { if (JSON.stringify(value ?? null).includes(r.id) || ownKey(key, r.id)) plan.kept.push(key); continue; }
    if (ownKey(key, r.id)) { plan.drop.push(key); continue; }
    if (!JSON.stringify(value ?? null).includes(r.id)) continue;
    if (KEEP.includes(key)) { plan.kept.push(key); continue; }
    // Someone else is riding this account's ladder: their Coins come first, so nothing is removed.
    if (!opts.ignoreFollowBlock && /^ladder\/follow(-more)?\//.test(key) && [value].flat().some(f => f && f.following && hits(f.target, r.id))) return { ...plan, ok: false, why: 'another member is in this ladder: ' + key };
    plan.edit.push(key);
  }
  return plan;
}
export function retireTargetFor(user) {
  const name = String(user && (user.email || user.username || user.displayName || user.id) || '').toLowerCase();
  return user && /^user_[A-Za-z0-9]{6,64}$/.test(user.id) && name.length >= 4 ? { id: user.id, name } : null;
}
