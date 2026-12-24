// Challenge Center HUD model. Keeps four things separate and never invents a value:
//  1. the ladder's level, 2. the official tier preset (a fixed label, NOT earned),
//  3. the earned multiplier from verified settled legs, 4. confirmed Play Coins invested and realized profit.
// Anything that is not recorded reads "Unavailable". Pure functions: no network, no storage, no settlement.
(function (root) {
  const UNAVAILABLE = 'Unavailable';
  const num = (v) => (v === null || v === undefined || v === '' ? NaN : Number(v));
  const fin = (v) => Number.isFinite(num(v));
  const coins = (n) => Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' coins';
  const signed = (n) => (n >= 0 ? '+' : '\u2212') + coins(Math.abs(n));
  const level = (v) => (fin(v) ? Math.max(1, Math.min(10, Math.round(num(v)))) : null);

  function tierPreset(tiers, lvl) {
    const t = Array.isArray(tiers) && lvl ? tiers[lvl - 1] : null;
    return t && fin(t.mult) ? { name: String(t.name), text: 'Official tier ' + num(t.mult).toFixed(1) + '\u00d7 (preset, not earned)' } : { name: '', text: '' };
  }

  function memberModel(follow) {
    const start = num(follow.startCoins);
    const now = num(follow.coins);
    const wins = num(follow.wins);
    const out = { mode: 'member', level: level(follow.currentLevel), multiplier: UNAVAILABLE, invested: UNAVAILABLE, profit: UNAVAILABLE, detail: '' };
    if (start > 0) out.invested = coins(start);
    if (start > 0 && Number.isFinite(now)) out.profit = signed(Math.round((now - start) * 100) / 100);
    if (start > 0 && Number.isFinite(now) && wins > 0) {
      out.multiplier = (now / start).toFixed(2) + '\u00d7';
      out.detail = 'Your entry \u00b7 earned from settled legs only';
    } else if (wins === 0) {
      out.multiplier = 'No settled legs yet';
      out.detail = 'Your entry \u00b7 pending and void legs change nothing';
    } else {
      out.detail = 'Your entry \u00b7 earned multiplier not recorded';
    }
    return out;
  }

  function tiffanyModel(official) {
    const c = official && official.compound;
    const out = { mode: 'tiffany', level: level(official && official.level), multiplier: UNAVAILABLE, invested: UNAVAILABLE, profit: UNAVAILABLE, detail: "Tiffany AI's ladder" };
    if (!c) return out;
    if (fin(c.startStake) && num(c.startStake) > 0) out.invested = coins(num(c.startStake));
    const missing = Array.isArray(c.missingDays) ? c.missingDays : [];
    if (c.complete === true && missing.length === 0 && fin(c.multiplier)) {
      out.multiplier = num(c.multiplier).toFixed(2) + '\u00d7';
      if (fin(c.stakeNow) && fin(c.startStake)) out.profit = signed(Math.round((num(c.stakeNow) - num(c.startStake)) * 100) / 100);
    } else if (missing.length) {
      out.detail = "Tiffany AI's ladder \u00b7 Day " + missing.join(' & ') + ' odds not recorded';
    }
    return out;
  }

  function outcomeOf(card) {
    if (!card) return 'PENDING';
    if (card.pendingSlot === true || String(card.outcome || '').toUpperCase() === 'PENDING') return 'PENDING';
    const values = [card.outcome, card.statResult, card.result]
      .map((value) => String(value || '').toUpperCase())
      .filter(Boolean);
    if (values.some((value) => value === 'HIT' || value === 'WON' || value === 'WIN')) return 'HIT';
    if (values.some((value) => value === 'LOST' || value === 'LOSS')) return 'LOST';
    if (values.some((value) => value === 'VOID' || value === 'MISS')) return values.find((value) => value === 'VOID' || value === 'MISS');
    return 'PENDING';
  }

  function verifiedDaySix(payload) {
    if (!payload || payload.locked || payload.source !== 'Ai_Tiffany' || payload.level !== 6 || payload.done !== 5) return null;
    const row = Array.isArray(payload.days) ? payload.days.find((day) => day && day.day === 6) : null;
    const leg = row && Array.isArray(row.legs) ? row.legs[0] : null;
    if (!row || outcomeOf(row) !== 'PENDING' || (row.result && row.result !== 'PENDING') ||
        (row.statResult && row.statResult !== 'PENDING') || row.publishToMembers !== true ||
        row.date !== '2026-12-23' || row.game !== 'DET @ OKC' ||
        !(row.gameId === '0022600421' || (typeof row.note === 'string' && row.note.includes('NBA event 0022600421'))) ||
        row.odds !== 1.9 || row.legs.length !== 1 || !leg || leg.player !== 'Shai Gilgeous-Alexander' ||
        leg.market !== 'Points' || leg.line !== 'Over 29.5' || leg.odds !== 1.9) return null;
    return row;
  }

  function effectiveOfficialLevel(official) {
    return verifiedDaySix(official) ? 7 : level(official && official.level);
  }

  function courtResultStatus(official, court) {
    const row = Array.isArray(official?.days) ? official.days.find(d => d?.day === court) : null;
    const status = [row?.result, row?.statResult, row?.outcome].map(x => String(x || '').toUpperCase());
    if (status.some(x => x === 'LOST' || x === 'MISS' || x === 'LOSS')) return 'MISS';
    if (status.some(x => x === 'VOID' || x === 'PUSH')) return 'REPLAY';
    return 'PENDING';
  }

  function lastVerifiedCourt(official) {
    if (!official || official.source !== 'Ai_Tiffany' || !Number.isInteger(official.done) || official.done < 0 || official.done > 10) return 0;
    // The exact verified Day 6 display override is not a settled wallet mutation.
    return verifiedDaySix(official) ? 6 : official.done;
  }

  function hudModel({ official, follow, tiers } = {}) {
    const hasEntry = follow && fin(follow.startCoins) && num(follow.startCoins) > 0;
    const m = hasEntry ? memberModel(follow) : tiffanyModel(official);
    const preset = tierPreset(tiers, m.level);
    m.levelText = m.level ? 'LEVEL ' + m.level + (preset.name ? ' \u2022 ' + preset.name.toUpperCase() : '') : 'LEVEL ' + UNAVAILABLE.toUpperCase();
    m.tierText = preset.text;
    return m;
  }

  // Display-only scenario for the Admin-supplied combined prices; never pass to memberModel,
  // compound, wallet, settlement, cashout or slip acceptance.
  function adminHistoryPreview(official) {
    if (!official || official.locked || official.source !== 'Ai_Tiffany' || !Array.isArray(official.days)) return null;
    const dates = ['2026-12-06','2026-12-07','2026-12-09','2026-12-11','2026-12-20','2026-12-23'];
    const prices = [1.40,1.88,1.50,1.80,1.56,1.90];
    const games = ['BOS vs DET','SAC @ DEN','SAS @ MEM','UTA @ LAL · SAS @ BOS','ORL @ ATL','DET @ OKC'];
    const rows = dates.map((date,i) => official.days.find(d => d.day === i+1 && d.date === date && d.game === games[i]));
    if (rows.some(d => !d) || rows.slice(0,5).some(d => outcomeOf(d) !== 'HIT')) return null;
    if (outcomeOf(rows[5]) !== 'HIT' && !verifiedDaySix(official)) return null;
    // Preserve authoritative pricing where available. A discrepancy suppresses the scenario.
    if (rows.some((d,i) => fin(d.odds) && num(d.odds) !== prices[i])) return null;
    if (!fin(official.compound?.startStake) || num(official.compound.startStake) !== 50) return null;
    const product = prices.reduce((m,d) => m*d,1);
    const amount = Math.round(50*product*100)/100;
    // Admin-declared individual D7 prices: this product is not a verified combined quote.
    // Restrict to the current historical window; do not use an example after Day 7 settles.
    const d7 = official.days.find(d => d.day === 7);
    const status7 = [d7?.result,d7?.statResult,d7?.outcome].map(x=>String(x||'').toUpperCase());
    const final7 = status7.some(x => ['HIT','WON','WIN','LOST','LOSS','MISS','VOID','PUSH'].includes(x));
    // If a replacement or later-day pick is published, the old illustrative prices no longer apply.
    const expectedPlayers = new Set(['Luka Doncic','Austin Reaves']);
    const samePick = !d7 || (d7.date === '2026-12-24' && d7.legs?.length === 2 &&
      d7.legs.every(leg => expectedPlayers.delete(String(leg.player).normalize('NFD').replace(/[\u0300-\u036f]/g,'')) && String(leg.market).toLowerCase() === 'points'));
    const pendingToday = !final7 && samePick && official.done <= 6;
    const scenarioProduct = product * 1.15 * 1.24;
    const scenarioAmount = Math.round(50*scenarioProduct*100)/100;
    return { prices, multiplier:product.toFixed(2)+'×', value:coins(amount), gain:signed(amount-50),
      daySixSettled:outcomeOf(rows[5]) === 'HIT', today: pendingToday ? { multiplier:scenarioProduct.toFixed(2)+'×', value:coins(scenarioAmount), gain:signed(scenarioAmount-50) } : null };
  }
  // Future server snapshot boundary. This model is intentionally NOT connected to legacy
  // follow/currentLevel or canonical Tiffany data, localStorage, or the account total.
  // Amounts are integer hundredths of virtual Play Coins; adjustments are non-return
  // principal movements (transfer/re-entry reconciliation), NOT stage P&L.
  function slotLedgerModel(snapshot, expectedSlot) {
    const out = { mode: 'ledger-slot', slot: expectedSlot, invested: UNAVAILABLE, balance: UNAVAILABLE,
      profit: UNAVAILABLE, multiplier: UNAVAILABLE, lastCompletedLevel: null, pending: null };
    const amount = v => Number.isSafeInteger(v) && v >= 0;
    const validLevel = v => Number.isInteger(v) && v >= 0 && v <= 10;
    const id = v => typeof v === 'string' && v.trim().length > 0;
    if (!snapshot || !Number.isInteger(expectedSlot) || expectedSlot < 1 || expectedSlot > 5 ||
        snapshot.slot !== expectedSlot || !id(snapshot.entryId) || !Number.isSafeInteger(snapshot.version) ||
        snapshot.version < 0 || snapshot.complete !== true) return out;
    if (amount(snapshot.initialInvestedMinor) && snapshot.initialInvestedMinor > 0)
      out.invested = coins(snapshot.initialInvestedMinor / 100);
    if (amount(snapshot.settledBalanceMinor)) out.balance = coins(snapshot.settledBalanceMinor / 100);
    if (out.invested !== UNAVAILABLE && out.balance !== UNAVAILABLE &&
        Number.isSafeInteger(snapshot.netPrincipalAdjustmentMinor) &&
        Number.isSafeInteger(snapshot.initialInvestedMinor + snapshot.netPrincipalAdjustmentMinor) &&
        snapshot.initialInvestedMinor + snapshot.netPrincipalAdjustmentMinor >= 0) {
      const net = snapshot.settledBalanceMinor - snapshot.initialInvestedMinor - snapshot.netPrincipalAdjustmentMinor;
      if (Number.isSafeInteger(net)) out.profit = signed(net / 100);
    }
    if (validLevel(snapshot.lastCompletedLevel)) out.lastCompletedLevel = snapshot.lastCompletedLevel;
    // A transfer may start at a different stage; the slot history includes completed returns
    // since this entry began, not someone else's earlier picks or their historical X.
    const stages = snapshot.settledStages;
    if (snapshot.historyComplete !== true || !Array.isArray(stages) ||
        new Set(stages.map(s => s?.receiptId)).size !== stages.length) return out;
    let factor = 1;
    for (const stage of stages) {
      if (!stage || !id(stage.receiptId) || !validLevel(stage.stage) || stage.stage === 0 ||
          !['HIT','LOSS','VOID'].includes(stage.outcome)) return out;
      if (stage.outcome === 'VOID') continue;
      if (!amount(stage.stakeMinor) || stage.stakeMinor === 0 || !amount(stage.returnMinor) ||
          stage.priceVerified !== true || !Number.isFinite(stage.decimalOdds) || stage.decimalOdds <= 1 ||
          (stage.outcome === 'LOSS' && stage.returnMinor !== 0) ||
          (stage.outcome === 'HIT' && Math.abs(stage.returnMinor - Math.round(stage.stakeMinor * stage.decimalOdds)) > 1)) return out;
      factor *= stage.returnMinor / stage.stakeMinor;
      if (!Number.isFinite(factor)) return out;
    }
    out.multiplier = factor.toFixed(2) + '×';
    const q = snapshot.pending;
    // A complete, server-quoted PENDING next stage can never change settled values.
    if (q && q.status === 'PENDING' && q.quoteVerified === true && id(q.quoteId) &&
        out.lastCompletedLevel !== null && out.lastCompletedLevel < 10 &&
        q.stage === out.lastCompletedLevel + 1 && Number.isFinite(q.decimalOdds) &&
        q.decimalOdds > 1 && q.decimalOdds <= 1000 && amount(q.stakeMinor) &&
        q.stakeMinor > 0 && q.stakeMinor <= snapshot.settledBalanceMinor &&
        q.stakeMinor === snapshot.settledBalanceMinor && out.profit !== UNAVAILABLE) {
      const value = Math.round(q.stakeMinor * q.decimalOdds);
      const gain = value - snapshot.initialInvestedMinor - snapshot.netPrincipalAdjustmentMinor;
      if (Number.isSafeInteger(value) && Number.isSafeInteger(gain) && Number.isFinite(factor * q.decimalOdds))
        out.pending = { tone: 'orange', label: 'Pending · if win (projection only)',
          balance: coins(value / 100), profit: signed(gain / 100), multiplier: (factor * q.decimalOdds).toFixed(2) + '×' };
    }
    return out;
  }

  // Presentation helper for the independent preview fixture: production will invoke this only
  // after the signed-in, selected-slot response is authoritative. No writes or fallback.
  function paintSlotLedgerHud(element, model) {
    if (!element || !model) return;
    const rows = [
      ['Last completed court', model.lastCompletedLevel === null ? UNAVAILABLE : String(model.lastCompletedLevel)],
      ['Invested Play Coins', model.invested], ['Settled balance', model.balance],
      ['Settled profit (net of transfers)', model.profit], ['Settled multiplier', model.multiplier],
    ];
    element.replaceChildren();
    const doc = element.ownerDocument;
    const settled = doc.createElement('section');
    settled.setAttribute('aria-label', 'Settled virtual ladder');
    for (const [label, value] of rows) {
      const row = doc.createElement('p'); row.textContent = label + ': ' + value; settled.append(row);
    }
    element.append(settled);
    const pending = doc.createElement('section');
    pending.setAttribute('aria-label','Pending projection');
    pending.style.color = '#fbbf24';
    pending.style.border = '1px solid #f59e0b';
    pending.style.padding = '0.6rem';
    pending.style.borderRadius = '0.6rem';
    pending.style.marginTop = '0.5rem';
    pending.textContent = model.pending
      ? model.pending.label + ' · ' + model.pending.balance + ' · ' + model.pending.profit + ' · ' + model.pending.multiplier
      : 'Pending projection: ' + UNAVAILABLE;
    element.append(pending);
  }

  const api = { slotLedgerModel, paintSlotLedgerHud, hudModel, verifiedDaySix, effectiveOfficialLevel, lastVerifiedCourt, courtResultStatus, adminHistoryPreview, UNAVAILABLE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CKLadderHud = api;
})(typeof window !== 'undefined' ? window : globalThis);
