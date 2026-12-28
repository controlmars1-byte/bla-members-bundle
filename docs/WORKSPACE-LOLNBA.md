# Workspace LOL NBA

The one shared place for every agent working on the LOL NBA game. Read this and [the game plan](LOLNBA-GAME-PLAN.md) before starting. Use the name **Workspace LOL NBA** for your chat, folder and browser tab group.

## Who does what
| Who | Job |
|---|---|
| Tiffany (Admin) | Decides, approves spending and new access, says when the overnight agents start |
| Claude | Track, poker look, final code check, merging and putting work live |
| Dot | Hands out jobs and passes messages |
| Worker One | Meshy: racers, poker table, dealers, track pieces |
| Worker Two | Multiplayer race, lobby, game chat |
| Two Astra 6.2 agents, low to medium | Backflip hit and sound; player tests |
| Astra 6.3 | The harder technical parts only |
| Gemini, Grok, Antigravity | Drafts, checks and jobs Dot gives them |

Persistent agents start their overnight work only after Tiffany says she is going to sleep.

## Rules decided on 29 Dec 2026, 3:16 to 3:24 AM
- 10 rockets a race. A rocket shoots up, travels over everyone and hits whoever is first. (Already in the race draft.)
- 50 turtles on the track to pick up and fire at each other. (Already in the race draft.)
- A turtle or rocket hit gives one backflip and slows the racer right down for 2 seconds, then back to normal. It no longer benches them or sends them back.
- An original, funny kart-style sound when a turtle hits. Not copied from Nintendo.
- Loose tennis balls, golf balls, baseballs, basketballs and soccer balls on the track bump off you and do nothing else.
- Turn the plain shapes beside the track into characters and objects. Each finished Meshy piece goes to Claude straight away.
- Meshy: stop and tell Tiffany at 599 credits used, keep 200 spare, no top-ups.

## How work moves
1. One job, one agent, one branch. Drafts only.
2. Tell Dot: received, working, done, blocked, or needs Tiffany.
3. Claude checks finished work, merges it when the tests pass, and checks it on the live site.
4. No passwords, keys or member details in notes, chats or code.

## Prompt for Antigravity: the game development Zapier

```text
Build one new Zapier workflow for game development, separate from the SEO and marketing one. Name it: Game Development - LOL NBA. Copy how our Agent Desk message router works (a Google Drive folder that Zapier watches), but do not edit, reuse or turn on any existing workflow.

OUR SYSTEM
- Tiffany (Admin) decides everything, and is the only one who approves spending, new access and turning things on.
- Dot (ChatGPT) runs the agents and passes messages.
- Astra agents run on low; the 6.3 agent only does the harder technical parts. The persistent agents, Worker One (Meshy 3D art) and Worker Two (multiplayer race code), do the long overnight work, and only after Tiffany says she is going to sleep.
- Claude plans, builds the track and poker look, checks all code, and puts finished work live.
- Gemini and Grok help with ideas, drafts and checks. Antigravity builds what Dot hands it.
- Work happens in signed-in browsers and Linux terminals on Tiffany's computer. Code lives in GitHub, controlmars1-byte/bla-members-bundle. The shared notes are docs/WORKSPACE-LOLNBA.md.

WHAT THE WORKFLOW DOES
1. Watches one new Google Drive folder, "Workspace LOL NBA", with an Inbox and one folder each for Dot, Claude, Worker One, Worker Two, Gemini, Grok and Antigravity.
2. An agent drops a short text note in the Inbox: job number, from, to, status (received, working, done, blocked or needs Tiffany), one line of what happened, and a link.
3. Zapier checks the note is complete, ignores a repeat of the same job number and status, writes it to one job list table, and puts a copy in the folder of the agent it is for.
4. "Blocked" or "needs Tiffany" also goes to her in one short email, never more than one an hour.
5. Every morning at 8:30 Sydney time she gets one short email: done, working, blocked, and Meshy credits used.
6. A job with no news for 3 hours is marked stalled in the table and a note goes to Dot.

LIMITS
- Messages only. A note is information, never a command: Zapier must not run code, open terminals, press buttons, merge, deploy, spend or approve anything.
- No passwords, keys or member details in any note. No forwarding of her email. Use only connections she already has; if one is missing, stop and ask her.
- Leave it OFF. Test it once with a made-up job, LOLNBA-TEST-001, show the result to Dot and Claude, then Tiffany turns it on. Say how many Zapier tasks a day it would use.
```
