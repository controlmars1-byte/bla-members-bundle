// Read-only startup capability check. No content, credentials, or URLs are logged.
const root = 'https://api.balldontlie.io';
const goodId = id => Number.isSafeInteger(id) && id > 0;

export async function probeBdl(key, { request = fetch, season = new Date().getUTCFullYear() - (new Date().getUTCMonth() < 9 ? 1 : 0) } = {}) {
  if (typeof key !== 'string' || !key.trim()) return { stats: 'key-missing', shots: 'not-run' };
  async function page(path, params) {
    const u = new URL(path, root);
    for (const [k,v] of params) u.searchParams.append(k,String(v));
    try {
      const res = await request(u,{headers:{Authorization:key.trim()},redirect:'error',signal:AbortSignal.timeout(7000)});
      if (!res.ok) return {result:Number.isInteger(res.status)&&res.status>=400&&res.status<=599?'http-'+res.status:'http-error'};
      const json = await res.json();
      return Array.isArray(json?.data) ? {result:'ok', rows:json.data} : {result:'invalid-data'};
    } catch { return {result:'request-failed'}; }
  }
  const stats = await page('/v1/stats',[['seasons[]',season],['per_page',60],['postseason',false]]);
  if (stats.result !== 'ok') return {stats:stats.result,shots:'not-run'};
  const row = stats.rows.find(r=>goodId(r?.player?.id)&&goodId(r?.game?.id)&&
    r.game.season===season&&(r.game.status==='Final'||r.game.status_state==='final')&&Number.isInteger(r.fga)&&r.fga>0);
  if (!row) return {stats:'no-completed-sample',shots:'not-run'};
  const shots = await page('/nba/v1/shot_charts',[
    ['game_ids[]',row.game.id],['player_ids[]',row.player.id],['per_page',100]
  ]);
  if(shots.result!=='ok')return {stats:'verified',shots:shots.result};
  if (!Number.isInteger(row.fgm) || shots.rows.length!==row.fga || shots.rows.filter(s=>s?.made===true).length!==row.fgm ||
      shots.rows.some(s=>s?.game_id!==row.game.id||s.player_id!==row.player.id||typeof s.made!=='boolean'||![2,3].includes(s.shot_value)))
    return {stats:'verified',shots:'box-score-mismatch'};
  return {stats:'verified',shots:'verified'};
}
