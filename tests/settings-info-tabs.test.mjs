import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../site/info.html', import.meta.url), 'utf8');
const settings = readFileSync(new URL('../site/settings.html', import.meta.url), 'utf8');
const infoJs = readFileSync(new URL('../site/gemini/info.js', import.meta.url), 'utf8');

test('Info page has compact accessible tabs for Ladder Challenge, Props & Signals, and Signal Results', () => {
  assert.match(html, /role="tablist"\s+aria-label="Settings info topics"/);
  assert.match(html, /id="info-tab-ladder"[^>]*aria-selected="true"[^>]*aria-controls="info-panel-ladder"[^>]*>Ladder Challenge<\/button>/);
  assert.match(html, /id="info-tab-props"[^>]*aria-selected="false"[^>]*aria-controls="info-panel-props"[^>]*>Props &amp; Signals<\/button>/);
  assert.match(html, /id="info-tab-results"[^>]*aria-selected="false"[^>]*aria-controls="info-panel-results"[^>]*>Signal Results<\/button>/);

  assert.match(html, /role="tabpanel"\s+id="info-panel-ladder"[^>]*aria-labelledby="info-tab-ladder"/);
  assert.match(html, /role="tabpanel"\s+id="info-panel-props"[^>]*aria-labelledby="info-tab-props"[^>]*hidden/);
  assert.match(html, /role="tabpanel"\s+id="info-panel-results"[^>]*aria-labelledby="info-tab-results"[^>]*hidden/);

  // Existing truthful content preserved across tabs
  assert.match(html, /Ladder Challenge/);
  assert.match(html, /Joining a ladder late/);
  assert.match(html, /available entry choices shown on screen/);
  assert.match(html, /Cash out &amp; Crowns/);
  assert.doesNotMatch(html, /NFT/i);
  assert.doesNotMatch(html, /50,\s*100\s*or\s*150/);
  assert.doesNotMatch(html, /50\/100\/200/);
  assert.match(html, /Prop scores \(0–100\)/);
  assert.match(html, /Top Props/);
  assert.match(html, /Props filters/);
  assert.match(html, /Coins &amp; slips/);
  assert.match(html, /\/nba-rebound-props-guide\.html/);
  assert.match(html, /\/nba-last-10-hit-rate-guide\.html/);
  assert.match(html, /Honest note: No system can promise a win on every bet/);
  assert.match(html, /href="\/profile"/);

  // Deep link and results-settings-info.js hooks preserved
  assert.match(html, /id="signal-results-info"/);
  assert.match(html, /id="signal-results-audit"/);
  assert.match(infoJs, /location\.hash === "#signal-results-info"/);
  assert.match(html, /src="\/court-kings\/results-settings-info\.js(?:\?v=[\w-]+)?"/);

  // Keyboard navigation supported
  assert.match(infoJs, /ArrowRight/);
  assert.match(infoJs, /ArrowLeft/);

  // One settings page: both addresses open the dashboard Settings page, which brings in these cards. Old Signal Results links still work.
  assert.match(settings, /location\.hash === "#signal-results-info"/);
  for (const page of [html, settings]) assert.match(page, /location\.replace\("\/dashboard#\/\?member=settings"\)/);
});
