// An open page looks at its data again several times a minute, and almost always nothing has changed.
// The prop list is several MB once it is unpacked. The server gives every list a name made from what is in it (its ETag). Asked again
// with that name it answers "still the same" in a few bytes, so nothing is unpacked and nothing on the page is drawn again.
const names = new WeakMap();

// Gives back `shown` itself when the page already has the newest list, or else the new list.
export async function readList(shown, get = (...ask) => fetch(...ask)) {
  const name = shown && names.get(shown), headers = { Accept: 'application/json' };
  if (name) headers['If-None-Match'] = name;
  const res = await get('/api/court-kings/slate', { credentials: 'same-origin', headers });
  if (name && res.status === 304) {
    // The server has just looked at the King Props again and they still count: until then, and not a minute longer.
    const until = Number(res.headers.get('x-ck-until'));
    if (until && shown.kingProps) shown.kingProps.until = until;
    return shown;
  }
  const list = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(list?.error || list?.reason || `Request failed (${res.status})`), { status: res.status });
  const given = res.headers?.get?.('etag');
  if (given && list && typeof list === 'object') names.set(list, given);
  return list;
}

// All that the clock alone changes on the page: the games that have not started yet, and the day of the games.
export const moment = (list, dayOf, now = Date.now()) => `${dayOf(now)} ${(list?.props ?? []).filter((row) => !(Date.parse(row?.tipISO) <= now)).length}`;

export const alike = (a, b) => JSON.stringify(a) === JSON.stringify(b);
