// Fixture-only renderers. Never imported by production Props or AI Watching.
const esc = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]);
const labels = {pts:'Points',reb:'Rebounds',ast:'Assists',pa:'Points + Assists',pr:'Points + Rebounds',ra:'Rebounds + Assists',pra:'Points + Rebounds + Assists'};
export const fixtureCss = `
.tiffany-fixture{font:1rem system-ui;display:grid;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr));color:#f7faf8;background:#0e2119;padding:1rem}
.tiffany-fixture article{padding:1rem;margin:.5rem 0;border-radius:1rem;border:2px solid var(--edge,transparent);overflow-wrap:anywhere}
.tiffany-fixture [data-badge="tiffany"]{--edge:rgba(255,252,243,.84);background:#ffffff0a}
.tiffany-fixture [data-badge="queen"]{--edge:rgba(201,205,221,.66)}
.tiffany-fixture [data-badge="king"]{--edge:#e9b64d}
.tiffany-fixture .badge{color:var(--edge);font-weight:650}
`;
export function renderFixtureViews(boardRows, qualified) {
  const byId=new Map(qualified.map(entry=>[entry.propId,entry]));
  const card=(prop, key, label)=>`<article data-badge="${key}">${label?`<span class="badge">${esc(label)}</span>`:''}
    <h3>${esc(prop.player)}</h3><p>${esc(labels[prop.market])} · Over ${esc(prop.line)}</p></article>`;
  return `<main class="tiffany-fixture"><section aria-label="Props"><h2>Props</h2>${boardRows.map(row=>{
    const match=byId.get(row.id);
    if(match)return card(match.prop,'tiffany',match.badge.label);
    return card(row,row.king?'king':row.queen?'queen':'none',row.king?'King Signal':row.queen?'Queen Signal':'');
  }).join('')}</section><section aria-label="AI Watching"><h2>AI Watching</h2>
  ${qualified.map(entry=>card(entry.prop,'tiffany',entry.badge.label)).join('')}</section></main>`;
}
