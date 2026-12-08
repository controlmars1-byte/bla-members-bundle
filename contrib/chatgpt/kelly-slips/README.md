# Kelly % + Pending Slips plug-in

**Branch:** `chatgpt/kelly-slips`  
**Mode:** tracking / simulation only. Approval records a member's plan; no sportsbook execution.

## Files
- `server.js`: paste into `server.mjs` near the Middling Hub helpers. Add dispatcher line:
  `if (route === "ps" || route.startsWith("ps/")) return psRoute(req, route, m, user, admin, kv2, deps, now, url);`
  The helper expects existing `PSK`, `bltId`, `memberOf`, `sizingView`, `blaLocked`, `json2`, `deny`, `body`, `str`, `num2`, `clean`, `blaRateOk`, and `blaAudit`.
- `client.js`: paste into the compiled app's Slip-tab component area; render `blaPendingSlips()` inside the existing Slip tab. Call `blaPsAddMiddle(calculatorPayload)` from the Middle Calculator's Add to Pending action.
- `styles.css`: append to the app stylesheet.
- `test.mjs`: isolated tests for middle validation and the joint-outcome Kelly optimiser.

## Routes and storage
- `GET /api/ps/pending`: returns the signed-in member's pending and approved slips.
- `POST /api/ps/add`: validates and adds a calculator middle to `ps/<memberId>`.
- `POST /api/ps/approve`: approves a pending slip with server-calculated Standard Unit or Kelly stake.
- `POST /api/ps/remove`: marks a pending slip removed.
- `POST /api/ps/edit`: edits a pending slip and appends a snapshot to its history.
- `POST /api/ps/revise`: creates a new pending revision from an approved slip; the approved record is preserved.
- Uses existing per-member `PSK(uid)` storage. The existing `POST /api/mh/slip` route continues to add Hub posts; no Hub post is mutated.

## Kelly safety gate — OFF
Kelly is deliberately disabled in both the UI and server approval route. The current package has no verified, defensible probability source; member-entered joint-outcome estimates are not an acceptable source. The dormant calculation helper is not exposed as an approval path. The server returns HTTP 403 for any direct Kelly approval attempt. Do not re-enable Kelly until a source with auditable provenance, calibration evidence and a documented joint-outcome methodology is implemented and reviewed. Standard Unit is the only available approval method.

## Standard Unit
Reads the member's existing bankroll/unit via `memberOf()` and `sizingView()`. The member selects a unit count (0.1–10); stake per leg is the saved unit multiplied by that count. Server recomputes it at approval.

## Limitations / integration notes
- The UI does not edit the original Middling Hub post. It adds a separate personal slip.
- Approved revisions create a new pending record linked by `revisionOf`; the prior approved record remains unchanged. Pending edit/revise routes are exposed for Claude to wire to the existing calculator/editor UI.
- Tip-off lock is enforced at approval using the stored game's `tipUTC`.
- Duplicate approval is rejected because only `pending` slips can be approved.
- Member isolation is enforced by loading only `PSK(user.id)`.
- This first plug-in does not implement live status or settlement; never infer results. Approved slips remain records for Claude's settlement integration.
- Standard Unit stakes are equal on both legs in this first pass. Separate per-leg sizing can be added after Tiffany approves a precise exposure rule.
- Currency display uses the app's existing `blaMoney()` helper.
