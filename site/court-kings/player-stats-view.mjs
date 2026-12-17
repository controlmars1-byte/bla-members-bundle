import { labelYear, markets, playerRows, regularSeason } from './player-stats.mjs';

const formatTime = new Intl.DateTimeFormat('en-AU', {
  timeZone: 'Australia/Melbourne', day: 'numeric', month: 'short', year: 'numeric',
  hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
});

function minutes(n) {
  if (!Number.isFinite(n)) return '—';
  // Never display an ineligible value as the threshold it fell short of.
  const rounded = Number(n.toFixed(1));
  if ([27, 28, 30].includes(rounded) && n < rounded) return '&lt;' + rounded;
  return n.toFixed(1);
}

function table(rows, preset, esc) {
  const under = preset === 'under';
  const totals = !under && preset !== 'minutes';
  const columns = totals ? ['Rank', 'Player', 'Team', 'GP', 'Total', 'Per game']
    : under ? ['Player', 'Team', 'Prop', 'GP', 'Season MPG', 'Last 5 MPG']
    : ['Player', 'Team', 'GP', 'Season MPG'];
  return `<table class="cks-stats-table" aria-label="${under ? 'Under Signals' : totals ? preset + ' leaders' : 'Minutes'}">
    <thead><tr>${columns.map(c => `<th scope="col" data-col="${c}">${c}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(p => {
      const cells = { Player: esc(p.name), Team: esc(p.team), GP: p.GP,
        Rank: '#' + p.rank, Total: p.total, 'Per game': p.average?.toFixed(2),
        'Season MPG': minutes(p.mpg), 'Last 5 MPG': minutes(p.last5) };
      if (under) {
        const r = p.prop;
        cells.Prop = `Under ${r.line} ${esc(r.marketLabel || r.market)}${r.opp ? ' vs ' + esc(r.opp) : ''}`;
      }
      return `<tr>${columns.map(c => `<td data-col="${c}">${cells[c]}</td>`).join('')}</tr>`;
    }).join('')}</tbody>
  </table>`;
}

export function playerStatsView(state, esc, now = new Date()) {
  const { preset, minimum, today, data, loading } = state.stats;
  const season = regularSeason(now);
  const year = labelYear(now);
  const source = `https://www.nba.com/stats/players/traditional?Season=${season}&amp;SeasonType=Regular+Season&amp;PerMode=Totals`;
  const available = data?.season === season && ['fresh', 'stale'].includes(data.status) &&
    Number.isFinite(data.updated) && data.players?.length;
  const under = preset === 'under';
  const mins = preset === 'minutes';
  const top = !under && !mins;
  const stale = available && data.status === 'stale';
  const modes = [['PTS', 'Top 50', top], ['minutes', 'Minutes', mins], ['under', 'Under Signals', under]];
  const rows = available ? playerRows(data.players, state.slate, { preset, minimum, today, query: state.q }, now) : [];
  const description = under ? 'Season MPG strictly below 28. Only matched Under props. Research only, with no change to scores or stakes.'
    : mins ? 'Season minutes divided by games played. The cutoff includes players exactly on the line.'
    : 'Season totals across the league. Ties share a rank. Search and slate keep the original places.';
  const message = !available ? (loading ? 'Checking NBA.com for season totals…' : 'NBA.com totals unavailable. No verified snapshot for this season.')
    : (today || under) && state.loading ? 'Loading the current slate…'
    : (today || under) && state.error ? 'Slate unavailable. League totals are still available.'
    : !rows.length ? (state.q ? 'No matches. Try clearing your search.' : today ? 'No matching players on today’s Melbourne slate.' :
      under ? 'No matched Under props below 28 MPG.' : 'No matching players with verified figures.') : '';
  return `<section class="cks-main cks-stats" aria-label="Player Stats">
    <div class="cks-stats-head">
      <div><h2>Player Stats</h2><div class="cks-sub">${season.replace('-', '–')} Regular Season ·
        <a href="${source}" target="_blank" rel="noopener noreferrer">NBA.com ↗</a></div></div>
      <div class="cks-sub" role="status">${stale ? '<strong>Stale · </strong>' : ''}
        ${available ? 'Last updated ' + formatTime.format(data.updated) : loading ? 'Checking…' : 'Last updated —'}
      </div>
    </div>
    <div class="cks-stats-modes" role="group" aria-label="Player filters">
      ${modes.map(([value, label, selected]) => `<button type="button" class="cks-pill ${selected ? 'is-active' : ''}"
        data-act="stats-mode" data-mode="${value}" aria-pressed="${selected}">${label}</button>`).join('')}
    </div>
    <div class="cks-stats-controls">
      ${top ? `<select class="cks-select" aria-label="Season leaderboard" data-act="stats-market">
        ${Object.keys(markets).map(m => `<option value="${m}" ${m === preset ? 'selected' : ''}>Top 50 - ${m} (${year})</option>`).join('')}
      </select>` : mins ? `<div class="cks-seg" role="group" aria-label="Minimum season MPG">
        ${[27, 30].map(n => `<button type="button" class="${minimum === n ? 'is-active' : ''}" aria-pressed="${minimum === n}" data-act="stats-min" data-min="${n}">${n}+ MPG</button>`).join('')}
      </div>` : '<strong>Under 28 MPG · Under Signals</strong>'}
      <label><input type="checkbox" role="switch" data-act="stats-today" ${today ? 'checked' : ''}>Today’s slate</label>
    </div>
    <p class="cks-sub">${description}</p>
    ${message ? `<p class="cks-card-box" role="status">${message}</p>` : `
      <div class="cks-stats-note" aria-live="polite">${rows.length} ${under ? 'props' : 'players'} · ${today ? 'Today in Melbourne' : under ? 'Board slate' : 'All teams'}
        ${under ? ' · — means five games unverified' : top ? ' · ' + preset : ''}
        ${rows.some(p => p.team === 'TOT') ? ' · TOT = multiple teams' : ''}</div>
      ${table(rows, preset, esc)}`}
  </section>`;
}
