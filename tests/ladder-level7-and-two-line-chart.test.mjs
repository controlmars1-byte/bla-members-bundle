import { unsettledLadderView } from './helpers/unsettled-day6.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CK_LADDER_TIERS, ckOfficialLadderView } from '../site/ladder-official.mjs';
import { createCourtKingsSlateService } from '../site/court-kings/pipeline.mjs';

test('Challenge Center reconciles Level 7 display progression and dynamic Play Coins without mutating settlement or VOID audit', () => {
  const win = {};
  new Function('window', readFileSync(new URL('../site/gemini/ladder-hud.js', import.meta.url), 'utf8'))(win);
  const { hudModel, verifiedDaySix, effectiveOfficialLevel, UNAVAILABLE } = win.CKLadderHud;

  const official = unsettledLadderView();
  assert.ok(verifiedDaySix(official), 'verifiedDaySix matches canonical Day 6 SGA 31-pt event 0022600421');
  assert.equal(effectiveOfficialLevel(official), 7, 'effective display level advances to Level 7');

  // Spectator / unfollowed view at effective Level 7: starting 50.00 coins, honest missing Day 3 & 4 odds
  const specHud = hudModel({
    official: { level: effectiveOfficialLevel(official), compound: official.compound },
    follow: null,
    tiers: CK_LADDER_TIERS,
  });
  assert.equal(specHud.level, 7);
  assert.equal(specHud.levelText, 'LEVEL 7 \u2022 FRANCHISE');
  assert.equal(specHud.invested, '50.00 coins');
  assert.equal(specHud.multiplier, UNAVAILABLE);
  assert.equal(specHud.profit, UNAVAILABLE);
  assert.match(specHud.detail, /Day 3 & 4 odds not recorded/);

  // Member following tiffany_ai with 50 or 150 real starting coins reconciles display level to 7 without altering coin balance
  for (const [startCoins, coins, wins, expMult, expProfit] of [
    [50, 50, 0, 'No settled legs yet', '+0.00 coins'],
    [150, 234, 1, '1.56\u00d7', '+84.00 coins'],
  ]) {
    const memberHud = hudModel({
      official: { level: 7, compound: official.compound },
      follow: { target: 'tiffany_ai', startCoins, coins, wins, currentLevel: 7 },
      tiers: CK_LADDER_TIERS,
    });
    assert.equal(memberHud.level, 7);
    assert.equal(memberHud.levelText, 'LEVEL 7 \u2022 FRANCHISE');
    assert.equal(memberHud.invested, `${startCoins.toFixed(2)} coins`);
    assert.equal(memberHud.multiplier, expMult);
    assert.equal(memberHud.profit, expProfit);
  }

  // Next-up Level 7 label remains; ball stays on last verified Court 6.
  const html = readFileSync(new URL('../site/challenge-center.html', import.meta.url), 'utf8');
  assert.match(html, /officialVerifiedLevel7 = Boolean\(window\.CKLadderHud && typeof window\.CKLadderHud\.verifiedDaySix === 'function'/);
  assert.match(html, /if \(officialVerifiedLevel7\) \{\s*hudOfficialLevel = 7;\s*\}/);
  assert.match(html, /lastGreenCourt = window\.CKLadderHud\.lastVerifiedCourt\(official\);\s*currentLevel = Math\.max\(1, lastGreenCourt\);/);
  assert.match(html, /Math\.max\(Number\(myFollowEntry\.currentLevel\) \|\| 0, 7\)/);
});

test('existing #449 pipeline provider selects nearest ~30% DraftKings alt Over lines for Luka Doncic & Austin Reaves and fails closed when unavailable', async () => {
  const mockFetch = async url => {
    const u = String(url);
    if (u.includes('espn.com') && u.includes('/scoreboard')) {
      return {
        ok: true,
        json: async () => ({
          events: [{
            id: '401910184',
            date: '2026-12-24T03:00:00Z',
            status: { type: { state: 'pre' } },
            competitions: [{
              competitors: [
                { homeAway: 'away', team: { id: '7', abbreviation: 'DEN' } },
                { homeAway: 'home', team: { id: '13', abbreviation: 'LAL' } },
              ],
            }],
          }],
        }),
      };
    }
    if (u.includes('espn.com') && u.includes('/roster')) {
      const isLal = u.includes('/teams/13/');
      return {
        ok: true,
        json: async () => ({
          team: { abbreviation: isLal ? 'LAL' : 'DEN' },
          athletes: isLal
            ? [
                { id: '3945274', fullName: 'Luka Doncic', position: { abbreviation: 'PG' }, injuries: [] },
                { id: '4066457', fullName: 'Austin Reaves', position: { abbreviation: 'SG' }, injuries: [] },
                { id: '9999991', fullName: 'No Alt Guard', position: { abbreviation: 'G' }, injuries: [] },
              ]
            : [],
        }),
      };
    }
    if (u.includes('sports.core.api.espn.com') && u.includes('/propBets')) {
      return {
        ok: true,
        json: async () => ({
          pageCount: 1,
          items: [
            // Luka Doncic Total Points 34.5 (-109 / -117) -> 70% target = 24.15 -> nearest milestone 25+ (Over 24.5 @ -660 / 1.15)
            { athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/3945274' }, type: { name: 'Total Points' }, current: { target: { value: 34.5 } }, odds: { american: { value: '-109' }, decimal: { value: '1.91' } } },
            { athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/3945274' }, type: { name: 'Total Points' }, current: { target: { value: 34.5 } }, odds: { american: { value: '-117' }, decimal: { value: '1.85' } } },
            { athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/3945274' }, type: { name: 'Points Milestones' }, current: { target: { value: 25 } }, odds: { american: { value: '-660' }, decimal: { value: '1.15' }, total: { value: '25+' } } },
            { athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/3945274' }, type: { name: 'Points Milestones' }, current: { target: { value: 30 } }, odds: { american: { value: '-251' }, decimal: { value: '1.39' }, total: { value: '30+' } } },
            // Austin Reaves Total Points 23.5 (-114 / -111) -> 70% target = 16.45 -> nearest milestone 18+ (Over 17.5 @ -411 / 1.24, closer than Over 14.5 @ -950)
            { athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/4066457' }, type: { name: 'Total Points' }, current: { target: { value: 23.5 } }, odds: { american: { value: '-114' }, decimal: { value: '1.87' } } },
            { athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/4066457' }, type: { name: 'Total Points' }, current: { target: { value: 23.5 } }, odds: { american: { value: '-111' }, decimal: { value: '1.90' } } },
            { athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/4066457' }, type: { name: 'Points Milestones' }, current: { target: { value: 15 } }, odds: { american: { value: '-950' }, decimal: { value: '1.10' }, total: { value: '15+' } } },
            { athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/4066457' }, type: { name: 'Points Milestones' }, current: { target: { value: 18 } }, odds: { american: { value: '-411' }, decimal: { value: '1.24' }, total: { value: '18+' } } },
            { athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/4066457' }, type: { name: 'Points Milestones' }, current: { target: { value: 20 } }, odds: { american: { value: '-262' }, decimal: { value: '1.38' }, total: { value: '20+' } } },
            // Player with no milestones posted + BDL returning 401 -> queenAltLine stays null
            { athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/9999991' }, type: { name: 'Total Points' }, current: { target: { value: 12.5 } }, odds: { american: { value: '-110' }, decimal: { value: '1.91' } } },
            { athlete: { $ref: 'http://sports.core.api.espn.com/v2/athletes/9999991' }, type: { name: 'Total Points' }, current: { target: { value: 12.5 } }, odds: { american: { value: '-110' }, decimal: { value: '1.91' } } },
          ],
        }),
      };
    }
    // Simulate BDL 401 Unauthorized
    if (u.includes('balldontlie.io')) return { ok: false, status: 401, json: async () => ({ error: 'Unauthorized' }) };
    return { ok: false, status: 404, json: async () => ({}) };
  };

  const svc = createCourtKingsSlateService({
    getBdlKey: () => 'expired-bdl-key',
    fetchImpl: mockFetch,
    now: () => new Date('2026-12-23T20:00:00Z'),
  });
  const slate = await svc.buildSlate({ kv: { get: async () => null } });
  const luka = slate.props.find(p => p.espnPlayerId === '3945274' && p.side === 'over');
  const reaves = slate.props.find(p => p.espnPlayerId === '4066457' && p.side === 'over');
  const noAlt = slate.props.find(p => p.espnPlayerId === '9999991' && p.side === 'over');

  assert.ok(luka?.queenAltLine);
  assert.equal(luka.line, 34.5);
  assert.equal(luka.queenAltLine.line, 24.5);
  assert.equal(luka.queenAltLine.americanOdds, '-660');
  assert.equal(luka.queenAltLine.decimalOdds, 1.15);
  assert.equal(luka.queenAltLine.bookmaker, 'DraftKings');

  assert.ok(reaves?.queenAltLine);
  assert.equal(reaves.line, 23.5);
  assert.equal(reaves.queenAltLine.line, 17.5);
  assert.equal(reaves.queenAltLine.americanOdds, '-411');
  assert.equal(reaves.queenAltLine.decimalOdds, 1.24);
  assert.equal(reaves.queenAltLine.bookmaker, 'DraftKings');

  assert.ok(noAlt);
  assert.equal(noAlt.queenAltLine, null, 'missing priced alt line stays null with 401 BDL');
});

test('Prop Breakdown defaults to regular and keeps Low plus an optional quoted Medium selectable on the chart', () => {
  const board = readFileSync(new URL('../site/court-kings/board.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../site/court-kings/board.css', import.meta.url), 'utf8');

  // The old secondary menu stays retired. The new three-option chooser requires a Medium offer.
  assert.doesNotMatch(board, /class="cks-breakdown-line-modes"/);

  // Regular-only default on player cards and initial Prop Breakdown open
  assert.doesNotMatch(board, /r\.queenAltLine \? queenResearchLabel\(r\)/);
  assert.match(board, /const tier = medium && !mediumChanged && savedChartMode === 'medium' \? 'medium' :\s*low && savedChartMode === 'alt' \? 'alt' : 'main';/);
  assert.match(board, /const activeLineMode = tier === 'main' \? 'main' : 'alt';/);
  assert.match(board, /const lineChoices = medium \?/);

  // Each selectable line has its own pressed state. A selected Medium never selects Low.
  assert.match(board, /class="cks-l10-line is-main[^"]*"[^>]*data-act="pick-chart-line"[^>]*data-mode="main"[^>]*aria-pressed="\$\{activeLineMode === 'main'\}"/);
  assert.match(board, /class="cks-l10-line is-alt[^"]*"[^>]*data-act="pick-chart-line"[^>]*data-mode="alt"[^>]*aria-pressed="\$\{tier === 'alt'\}"/);
  assert.match(board, /class="cks-l10-line is-medium[^"]*"[^>]*data-act="pick-chart-line"[^>]*data-mode="medium"[^>]*aria-pressed="\$\{tier==='medium'\}"/);

  // Genuine push/void/missing outcome handling
  assert.match(board, /if \(g\?\.void === true \|\| g\?\.didNotPlay === true/);
  assert.match(board, /if \(g\.stat === activeLine\) return 'push';/);
  assert.match(board, /if \(activeLineMode === 'alt'\) return '';/);

  // Regular BLUE and ~30% Alt GREEN styling before locked desktop Pro anchor
  assert.match(css, /\.cks-l10-line\.is-main::before\s*\{\s*border-top:\s*2px solid #38bdf8;/);
  assert.match(css, /\.cks-l10-line\.is-alt::before\s*\{\s*border-top:\s*2px solid #22c55e;/);
});
