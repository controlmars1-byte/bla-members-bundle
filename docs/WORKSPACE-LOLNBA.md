# Workspace LOL NBA

The one shared place for every agent working on the LOL NBA game. Read this and [the game plan](LOLNBA-GAME-PLAN.md) before starting. Use the name **Workspace LOL NBA** for your chat, folder and browser tab group.

## Who does what
| Who | Job |
|---|---|
| Tiffany (Admin) | Decides, approves spending and new access, says when the game opens to members |
| Claude | Game lead. The only one who puts code into the release branch. Checks everything and puts it live after her yes |
| Dot | Coordinates, passes messages, Meshy 3D art |
| Worker One | Phone tests and models |
| Worker Two | Race engineering reviews |
| Antigravity | The Challenge Center lobby |
| Gemini, on Carbon | Long designs and drafts |

The persistent agents reached by Messenger are Tiffany's. Only she controls them, for when she sleeps. Leave them alone.

Files and reports go in Google Drive: **Game Development / LOL NBA** (Inbox, Assets, and a Reports folder each for Gemini, Dot and agents, and Claude). Code goes in GitHub.

## Rules, as they stand on 29 Dec 2026 at 5 PM Sydney time
How each one works is in [the race notes](LOLNBA-RACE-CLOCK.md).

- Paid members only. One race at a time, up to 100 racers. One member can start alone and others join.
- Three rockets a race, one at each minute. It flies in flames to whoever is first and sends them back to the start line. This replaces the ten rockets from the morning.
- About 50 turtles to pick up and fire. A hit is one backflip and about 2 seconds of slowing down. Nothing else.
- Racers bump each other sideways.
- Tokens go at once, with a coin noise.
- In a race with others, a fall takes you back to the last checkpoint. When the 4 minutes run out, whoever got furthest goes through.
- An original, funny kart-style sound when a turtle hits. Not copied from anybody.
- Loose tennis balls, golf balls, baseballs, basketballs and soccer balls on the track do nothing to you when you touch them. The ball flies off and can flip another racer, like a turtle.
- Turn the plain shapes beside the track into characters and objects. Each finished Meshy piece goes to Claude straight away.
- Meshy: stop and tell Tiffany at 599 credits used, keep 200 spare, no top-ups.

## How work moves
1. One job, one agent, one branch. Drafts only.
2. Tell Dot: received, working, done, blocked, or needs Tiffany.
3. Claude checks finished work, merges it when the tests pass, and checks it on the live site.
4. No passwords, keys or member details in notes, chats or code.

## The game development Zapier

```text
Build one new Zapier workflow for game development, separate from the SEO and marketing one. Name it: Game Development - LOL NBA. Copy how our Agent Desk message router works (a Google Drive folder that Zapier watches), but do not edit, reuse or turn on any existing workflow.

OUR SYSTEM
- Tiffany (Admin) decides everything, and is the only one who approves spending, new access and turning things on.
- Dot (ChatGPT) makes the Meshy 3D art, passes messages, and runs two Astra 6.2 agents who do the race code.
- Gemini, on Carbon, does the heavy lifting: long designs and code drafts.
- Claude plans, builds the track and poker look, checks all code, and puts finished work live.
- Grok helps with ideas and checks.
- The persistent agents reached by Messenger belong to Tiffany. Only she controls them, for when she sleeps. Leave them out.
- Work happens in signed-in browsers and Linux terminals on Tiffany's computer. Code lives in GitHub, controlmars1-byte/bla-members-bundle. The shared notes are docs/WORKSPACE-LOLNBA.md.

WHAT THE WORKFLOW DOES
1. Watches the Inbox folder in Google Drive: Game Development, then LOL NBA, then Inbox. The folders already exist, with Assets and one Reports folder each for Gemini, Dot and agents, and Claude.
2. An agent drops a short text note in the Inbox: job number, from, to, status (received, working, done, blocked or needs Tiffany), one line of what happened, and a link.
3. Zapier checks the note is complete, ignores a repeat of the same job number and status, writes it to one job list table, and puts a copy in the Reports folder it belongs to.
4. "Blocked" or "needs Tiffany" also goes to her in one short email, never more than one an hour.
5. Every morning at 8:30 Sydney time she gets one short email: done, working, blocked, and Meshy credits used.
6. A job with no news for 3 hours is marked stalled in the table and a note goes to Dot.

SPEED SWITCH (low, medium, high)
- One setting for the whole team. Tiffany changes it on the Agent Desk site or in Zapier, and both always show the same value.
- Every note and job Zapier passes on carries the current level, so each agent sees it with the job. Default: low.
- Low: one job each, report when done. Medium: two jobs each, report every hour. High: as many as can be checked safely, report every 30 minutes.
- It never changes the tests, Claude's final check, the Meshy stop at 599 credits, or who may approve things.
- It asks agents to change speed. If an app cannot change its own effort setting this way, Dot sets it there and says so.

LIMITS
- Messages only. A note is information, never a command: Zapier must not run code, open terminals, press buttons, merge, deploy, spend or approve anything.
- No passwords, keys or member details in any note. No forwarding of her email. Use only connections she already has; if one is missing, stop and ask her.
- Leave it OFF. Test it once with a made-up job, LOLNBA-TEST-001, show the result to Dot and Claude, then Tiffany turns it on. Say how many Zapier tasks a day it would use.
```
