// Owner-approved removal of named accounts. The list lives in the CK_RETIRED_ACCOUNTS setting, never in this file:
//   "<account id>=<start of its login name>;..."  An id only counts when the login name matches too.
// CK_RETIRE_MODE=delete removes them. Anything else only prints the plan.
const KEEP = ['admin/audit', 'ladder/house']; // the security log and the coin totals stay as they are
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
export function planRemoval(r, user, entries, isOwner) {
  const plan = { id: r.id, ok: true, why: null, drop: [], edit: [], kept: [] };
  if (user && !nameFits(r, user)) return { ...plan, ok: false, why: 'login name does not match' };
  if (isOwner) return { ...plan, ok: false, why: 'admin account' };
  for (const [key, value] of entries) {
    if (ownKey(key, r.id)) { plan.drop.push(key); continue; }
    if (!JSON.stringify(value ?? null).includes(r.id)) continue;
    if (KEEP.includes(key)) { plan.kept.push(key); continue; }
    // Someone else is riding this account's ladder: their Coins come first, so nothing is removed.
    if (/^ladder\/follow(-more)?\//.test(key) && [value].flat().some(f => f && f.following && hits(f.target, r.id))) return { ...plan, ok: false, why: 'another member is in this ladder: ' + key };
    plan.edit.push(key);
  }
  return plan;
}
