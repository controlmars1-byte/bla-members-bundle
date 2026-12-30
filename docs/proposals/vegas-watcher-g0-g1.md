# VEGAS WATCHER — Gate 0 Capability Matrix & Gate 1 Design Freeze

**Status:** Isolated offline G0–G2 implementation on `feat/vegas-watcher-audit` (PR `#530`).
**Live status:** **OFF** (`VEGAS_WATCHER_ENABLED_DEFAULT = false`). Zero routes mounted, zero background polling, zero spend, zero indexing, zero side-effect writes.

---

## Gate 0 — Source Entitlement & Capability Matrix

Verified against BALLDONTLIE's current official OpenAPI specification (`https://www.balldontlie.io/openapi/nba.yml`), official tier documentation (`https://nba.balldontlie.io/`), and the current `bla-members-bundle` repository without assuming capabilities or exposing credentials.

| Endpoint / Source | Documented Tier | Live / Post-Game | Event IDs / Sequence / Version | Timestamps Provided | Current Repo / Runtime Status |
|---|---|---|---|---|---|
| `GET /nba/v1/box_scores/live` (BALLDONTLIE) | **GOAT** (`$39.99/mo`, `600 req/min`; 7-day trial `5 req/min`) | Live in-progress games (all live games in 1 call) | **None.** Cumulative integer totals (`reb`, `oreb`, `dreb`, `ast`) only; no revision counter or correction flag | Game `period` + remaining `time` clock string only; **no** `updated_at` (retrieval UTC only) | Key is on Render (`BALLDONTLIE_API_KEY`, not exported in dev VM); GOAT-tier endpoints (`/v2/odds/player_props`, `/nba/v1/shot_charts`) returned `HTTP 200` on Render (`07:16Z` Dec 24). `/nba/v1/box_scores/live` not yet wired. |
| `GET /nba/v1/box_scores?date=YYYY-MM-DD` & `GET /v1/stats` (BALLDONTLIE) | Box Scores: **GOAT**; Stats: **ALL-STAR / GOAT** | In-progress & completed games (`period=1..4` accepted on `/v1/stats` only for completed games) | **None.** Cumulative integer totals overwritten in place | Game `date` / `datetime` + retrieval UTC only | `/v1/stats` wired & verified `HTTP 200` via `probeBdl` and `bdl-tv-tracker-feed.mjs`. |
| `GET /nba/v1/plays?game_id=<ID>` (BALLDONTLIE) | **GOAT** | Chronological play-by-play per game (1 call per game, unpaginated) | **No immutable event ID or revision counter.** Exposes `order` (sequential `1..N`, shifts if plays are inserted/deleted), `type`, `text`, `period`, `clock`, and `participants: int[]` | `wallclock` (nullable ISO `date-time` event time) + `period`/`clock` + our retrieval UTC; **no** edit/revision timestamp | Not yet wired. Requires snapshot diffing across `(period, clock, wallclock, type, participants, text)` rather than native provider revision IDs. |
| `cdn.nba.com/static/json/liveData/...` (`scoreboard` / `boxscore`) | **Undocumented public CDN** (no commercial API contract/SLA) | Live & final | Undocumented | Undocumented | Referenced in `server.mjs:2455-2456`, but returns **`HTTP 403 Forbidden`** from cloud/VM IPs. **STOPPED** per G0 Q3 pending owner terms/source review. |
| `site.api.espn.com/.../nba/summary?event=<ID>` | Undocumented public endpoint | Live & final | `plays[].id`, `sequenceNumber`, `participants[]` (no explicit `correction_of` flag) | `wallclock` + retrieval UTC | Currently used in `pipeline.mjs` for shot-zone coordinates and roster/schedule cross-checks only. |

### Gate 0 — Answers to All 10 Data Availability Questions

1. **Existing BALLDONTLIE tier & live box/PBP entitlement:** Render's active `BALLDONTLIE_API_KEY` is successfully accessing **GOAT-only** endpoints (`/v2/odds/player_props` and `/nba/v1/shot_charts` returned `HTTP 200` on Dec 24). Official BDL tier docs confirm **GOAT** includes `/nba/v1/box_scores/live`, `/nba/v1/box_scores`, and `/nba/v1/plays`. *Verification check before G3:* confirm in the BALLDONTLIE billing dashboard whether the active key is on **Paid GOAT (`600 req/min`)** rather than a **`5 req/min` trial window** (note `bdl-card-counts.mjs` currently spaces calls at `15.5s` / `~3.87 req/min`).
2. **Stable event IDs, version/sequence numbers, or correction markers:** **No feed in BALLDONTLIE exposes immutable play event IDs, revision version numbers, or explicit correction markers.** `NBABoxScore` has cumulative totals only; `NBAPlay` (`/nba/v1/plays`) has mutable sequential `order`, `period`, `clock`, `wallclock`, `type`, `text`, and `participants: int[]`. Consequently, strict `EVENT_LEDGER` confirmation requires deterministic PBP play-signature diffing across sequential `/nba/v1/plays` snapshots (or an authorized feed with stable `actionNumber`/version IDs); otherwise only the `TOTALS_ONLY` fallback is possible.
3. **Authorized, documented NBA official source:** **None currently licensed.** `cdn.nba.com/static/json/liveData/...` is undocumented and returns `HTTP 403 Forbidden` from cloud/VM IPs. Per G0 rule, we do **not** scrape or bypass `cdn.nba.com` and flag this for owner terms/source review.
4. **Event time vs update time vs retrieval time:** BDL `/nba/v1/box_scores/live` and `/v1/stats` provide **our retrieval time only** (no `updated_at`). BDL `/nba/v1/plays` provides **event time** (`wallclock`, nullable ISO `date-time`, plus `period`/`clock`) and **our retrieval time** (`retrieved_at` UTC), not an edit timestamp.
5. **Prior version retention:** **None.** BDL overwrites box scores and play-by-play in place. History begins strictly at the first approved G3 shadow poll, with **no retrospective backfill**.
6. **Documented rate limit & nightly polling budget:** Paid GOAT allows **`600 req/min`** (`Free/Trial = 5 req/min`, `ALL-STAR = 60 req/min` without box scores/plays). On a peak 12-game night (~8 concurrent games, 6-hour live window):
   - `/nba/v1/box_scores/live` every `30s` = **`2 req/min`** (`1` call covers all live games).
   - `/nba/v1/plays?game_id=<ID>` triggered **on-demand** whenever a player's `reb` or `ast` changes (plus periodic 2-min checkpoint & post-game `+15m` / `+2h` / `+18h` sweeps) = **`~3–6 req/min`**.
   - Total Watcher budget = **`~5–8 req/min`** (`< 1.5%` of Paid GOAT `600 req/min`), **incompatible** with a `5 req/min` trial key.
7. **Post-game official stat changes:** NBA overnight stat corrections silently overwrite totals/plays in `/nba/v1/box_scores?date=...`, `/v1/stats`, and `/nba/v1/plays?game_id=...` with no push changelog or `corrected_at` marker, requiring scheduled post-final reconciliation polls (`+15m`, `+2h`, `+18h`, `+42h` post-final).
8. **Totals-only fallback (`DECISION NEEDED`):** Disabled by default (`allowTotalsOnlyFallback = false`). Owner must decide whether to permit `TOTALS_ONLY` confirmations (strict monotonic drop + final match, any subsequent rise → `Unknown`) or require PBP event-diff evidence (`EVENT_LEDGER`) exclusively.
9. **Under-side hypothetical symmetry (`DECISION NEEDED`):** Currently restricted to graded Over misses on `REB`, `AST`, and `REB+AST`. Owner to confirm whether Under-side hits/misses should remain excluded or be shown symmetrically in the private section.
10. **Raw observation retention (`DECISION NEEDED`):** Recommended **90 days** rolling retention for raw payload snapshots (`ck_vw_raw_observations`) and **full-season** retention for compact normalized ledger/audit entries (`ck_vw_ledger_entries`, `ck_vw_state_transitions`). Owner to confirm retention window.

---

## Gate 1 — Design Freeze (Schema, Ledger Policy, State Table & Privacy)

### Recommended Isolated PostgreSQL Schema (Unmounted / Offline Until G3 Approval)

```sql
CREATE TABLE ck_vw_raw_observations (
  id bigserial PRIMARY KEY,
  idempotency_key text NOT NULL,
  game_id text,
  nba_schedule_date date,
  player_id text,
  stat text NOT NULL CHECK (stat IN ('reb', 'ast')),
  observed_total integer CHECK (observed_total >= 0), -- nullable: NULL is never zero
  source text NOT NULL,
  endpoint text NOT NULL,
  period smallint,
  source_timestamp timestamptz,
  source_version bigint,
  retrieved_at_utc timestamptz NOT NULL,
  payload_hash char(64) NOT NULL,
  is_official_final boolean NOT NULL DEFAULT false,
  events_json jsonb
);
CREATE INDEX idx_ck_vw_raw_obs_series ON ck_vw_raw_observations (game_id, player_id, stat, id);

CREATE TABLE ck_vw_ledger_entries (
  entry_id text PRIMARY KEY,
  game_id text NOT NULL,
  nba_schedule_date date NOT NULL,
  player_id text NOT NULL,
  stat text NOT NULL CHECK (stat IN ('reb', 'ast')),
  entry_type text NOT NULL CHECK (entry_type IN ('ACCRUAL', 'REVISION_DOWN', 'RESTORATION', 'UNATTRIBUTED')),
  event_id text,
  linked_revision_id text REFERENCES ck_vw_ledger_entries(entry_id),
  amount integer CHECK (amount > 0),
  before_value integer,
  after_value integer,
  policy_version text NOT NULL,
  created_at_utc timestamptz NOT NULL
);

CREATE TABLE ck_vw_state_transitions (
  transition_id bigserial PRIMARY KEY,
  game_id text NOT NULL,
  player_id text NOT NULL,
  stat text NOT NULL CHECK (stat IN ('reb', 'ast')),
  from_state text NOT NULL,
  to_state text NOT NULL CHECK (to_state IN ('None', 'Watch', 'Confirmed', 'Restored', 'Unknown')),
  reason text NOT NULL,
  confirmation_basis text NOT NULL CHECK (confirmation_basis IN ('EVENT_LEDGER', 'TOTALS_ONLY', 'UNCONFIRMED')),
  net_verified_removal integer NOT NULL DEFAULT 0,
  policy_version text NOT NULL,
  transitioned_at_utc timestamptz NOT NULL
);

CREATE TABLE ck_vw_stamp_audit (
  audit_id bigserial PRIMARY KEY,
  game_id text NOT NULL,
  player_id text NOT NULL,
  action text NOT NULL CHECK (action IN ('STAMP_ISSUED', 'STAMP_REMOVED')),
  previous_net integer NOT NULL,
  new_net integer NOT NULL,
  breakdown text NOT NULL,
  recorded_at_utc timestamptz NOT NULL
);
```

### Privacy Boundary Review
- **Private Top Prop Results Bottom Section (`renderVegasWatcherPrivateSection`):** Off by default (`enabled = false`). Displays `Watch`, `Confirmed`, `Restored`, `Unknown`, same-player/game `4+` stamp breakdown, and private-only hypothetical (`"Hypothetical: stat retained. Official result unchanged."`) for graded `miss` props on `REB`, `AST`, or `REB+AST`.
- **Public Archive (`site/court-kings/vegas-watcher-archive.mjs`):** Enforces `PUBLIC_ARCHIVE_ALLOWED_FIELDS` allowlist (`Confirmed` records only, including `−1`). Zero prop lines, picks, grades, hypotheticals, odds, coins, or member identifiers can enter data objects, HTML, URLs, or metadata. All pages emit `<meta name="robots" content="noindex,nofollow">` and `X-Robots-Tag: noindex, nofollow`.
