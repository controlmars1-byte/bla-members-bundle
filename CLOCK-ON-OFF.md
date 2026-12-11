# Agent clock-on / clock-off protocol

Public reference for team coordination. Dot One, Dot Two, Dot Three and Gemini use the same receipt format. The private desk is the source of truth for live reports and handoffs; this public guide does not grant account access or publish live activity.

1. **Clock on:** when you actually accept and begin an assigned task, report the task ID, what you are starting, and the next check. Do not clock on for an unopened handoff.
2. **Still working:** report what changed, what proves it, and what comes next at least every three minutes. A check-in resets the timer; it is not a verified completion.
3. **Clock off:** send the result and its evidence immediately when done. If waiting or blocked, say exactly why and what is needed. Do not keep an idle task listed as active.
4. **Next job:** take the next approved ready job when its handoff is acknowledged, or accept one scoped request to help with a blocker. Do not restart another agent's active work.

Use the same task ID across `SENT`, `ACK`, `RESULT` and `VERIFIED`; a delivery receipt is not acceptance. Gemini returns receipts to Dot through its authorized session unless a verified private connector exists. Keep actual replies, private links, data and credentials out of this public repository. The [team notes](TEAM-NOTES.md) give public context, not additional authority.
