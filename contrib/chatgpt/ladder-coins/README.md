# Ladder tab Coins chip

**Branch:** `chatgpt/ladder-coins`  
**Scope:** small client-only addition to the existing Rocket Ladder heading.

## Files
- `client.js`: `blaLadderCoinsChip()` component.
- `styles.css`: neon-green compact pill and claim button styles.

## Integration point
In the existing Rocket Ladder component, the header is currently structured as:

```js
a.jsxs("header",{className:"rk-head",children:[
  a.jsxs("div",{children:[
    a.jsx("h2",{id:"rk-h",className:"rk-title",children:"ROCKET LADDER CHALLENGE"}),
    a.jsx("p",{className:"rk-sub",children:"10 DAYS. 10 LEVELS. ONE MISSION."})
  ]}),
  null
]})
```

After pasting `client.js`, replace that second `null` child with `blaLadderCoinsChip()`. This puts the chip at the top-right of the heading without changing the rocket or ladder content. Append `styles.css` to the app stylesheet.

## Behaviour
- Reads the existing `GET blt` response.
- Existing account: shows its live balance using `blaTkF()`.
- No account: shows a button using the configured starting balance (e.g. “Claim 500 Coins” only when the configured grant is 500).
- Clicking uses the existing `POST blt/open` endpoint and refreshes from its response.
- Coins disabled: displays “Coins not open yet”; no claim action is offered.
- Uses the existing Coins ledger and server-side idempotency. It creates no second wallet, ledger, or balance logic.

## Safety / tests
- No server changes, database changes, new routes, payment functionality, or balance mutations outside the existing account-opening endpoint.
- No changes to Rocket Ladder rules.
- Claude should integrate in an isolated copy, verify the header alignment on mobile/desktop, test the unopened-account claim and existing-account balance states, and run the full existing test suite.
