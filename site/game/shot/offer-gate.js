// Finish Shot offer gate (#208 / Agent Desk). Pure and DOM-free.
// The optional finish-shot panel may be offered ONLY after a valid, natural Solo
// time-trial finish whose result has already been settled and saved by finishRun().
// Never on DNF (finishRun(true) = time ran out), never in Ghost Practice, never in
// Bot Race / Online modes, and at most once per run. The panel itself is record-neutral.
export function shouldOfferFinishShot({ dnf, practice, mode = "solo", finished, finishTime, offered } = {}) {
  if (dnf !== false) return false;                // DNF or unknown -> no offer
  if (practice) return false;                     // Ghost Practice result
  if (mode !== "solo") return false;              // Bot Race / Online / anything else
  if (finished !== true) return false;            // natural finish only
  if (!Number.isFinite(finishTime) || finishTime <= 0) return false;
  if (offered) return false;                      // one offer per run
  return true;
}
