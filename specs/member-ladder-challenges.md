That changes the member challenge system slightly. The key idea is that 50 Coins is the standard entry cost whether a member creates their own ladder or follows someone else's, and members get one free daily opportunity to customise their ladder selections before the games begin.

Here is the revised Claude building prompt.

# CLAUDE BUILD PROMPT — BLACK LABEL AI: MEMBER LADDER CHALLENGES & DAILY PROP CUSTOMISATION

## 1. Build objective

Extend the existing Black Label AI platform with a public Member Ladder Challenge system.

Members must be able to:
1. Pay 50 virtual Coins to create their own Ladder Challenge.
2. Pay 50 virtual Coins to follow another member's qualifying Ladder Challenge.
3. Follow an eligible AI Ladder Challenge for 50 virtual Coins.
4. Customise the player props in their followed ladder once per day, free of additional Coins, before the relevant games start.

This must be integrated into the existing platform, not built as a replacement.

## 2. Standard 50-Coin entry

The standard entry price is 50 virtual Coins.

Apply this consistently:
- 50 Coins to create your own ladder.
- 50 Coins to follow another member's ladder.
- 50 Coins to follow an AI ladder.

Rules:
- Deduct Coins once when the member confirms their entry.
- Show the entry price before confirmation.
- Check available balance.
- Prevent duplicate charges and duplicate entries.
- Record every transaction in the existing Coin ledger.
- Do not charge again for the daily free prop customisation.
- Coins are virtual game currency, not cash or real-money wagering.

## 3. Creating a member ladder

Any eligible member can create a personal ladder by paying 50 Coins.

The challenge must:
- Use only player props and odds actually available in the game.
- Have a maximum of TWO legs.
- Never invent or manufacture odds.
- Display the player, market, selection, line and verified available odds.
- Follow the existing game rules for progression and settlement.

The creator controls their own ladder selections, subject to the platform's rules.

## 4. Orbit qualification and public visibility

A member-created ladder initially follows the existing Orbit progression rules.

Once the ladder successfully progresses past ORBIT:

- Automatically make it publicly visible.
- Add it to the Member Ladder Challenges directory.
- Show the creator's username and ladder.
- Show the two-leg maximum, selected props, available odds, progression and results.
- Allow other members to choose to follow it for 50 Coins.

Do not hide qualifying member ladders.

Do not confuse member-created ladders with AI ladders or the Top Three Ranked Members' ladders.

## 5. Following another member or AI ladder

Members can browse and choose which eligible ladder they want to follow.

Available choices must include:
- Public member-created ladders that have passed Orbit.
- Eligible AI ladders.
- Other qualifying ladders available under the existing competition rules.

Each follow requires 50 Coins.

Once joined:
- Give the follower their own personal ladder record.
- Display the original creator or AI source.
- Keep the original creator's selections separate from the follower's selections.
- Track each follower's progress and results independently.
- Never let a follower change the original creator's ladder.

## 6. DAILY FREE PROP CUSTOMISATION — IMPORTANT

This is a central feature.

Every member who has paid 50 Coins to create or follow a qualifying ladder must receive ONE free opportunity each day to change their player prop selections before the relevant games start.

Members must be able to:
- Change a player selection.
- Change the prop market.
- Change the over/under line where available.
- Select different available players.
- Replace either leg, subject to the two-leg maximum.
- Move between eligible member-created and AI ladder sources, where the platform permits.

The member must not be locked into blindly copying the original ladder creator or AI selections.

**The original ladder is the starting template. The member's daily selections become their own personal version of that ladder.**

Daily customisation rules:
- One free edit window per member, per ladder, per day.
- All changes must be completed before the relevant game starts.
- Once the game starts, lock the affected selection.
- No editing after the event has started.
- No extra Coins for the daily edit.
- Show the member when their daily edit has been used.
- Show a countdown or clear deadline before games begin.
- Record the original selection and every replacement in the audit history.

Use the actual game schedule and Melbourne local date/time rules consistently.

## 7. Separate personal ladders and results

Every member must have their own independently tracked ladder.

For example:

- Member A creates a two-leg ladder.
- Member B pays 50 Coins to follow Member A.
- Member B changes one player prop before the game starts.
- Member A keeps the original selections.
- Member B's personal ladder is settled against Member B's selections.

The creator and follower must never have their results accidentally combined.

Apply the same separation when members follow AI ladders.

## 8. Dashboard design

Create a dedicated Member Ladder area with:

- Create My Ladder — 50 Coins.
- Browse Member Ladders.
- Browse AI Ladders.
- Follow a Ladder — 50 Coins.
- My Created Ladders.
- My Followed Ladders.
- Daily Free Edit Available / Used.
- Two-Leg Selection Builder.
- Available Player Props and Odds.
- Orbit Progress.
- Live Challenge Status.
- Settled Results and History.

Display the source of every ladder clearly:
MEMBER CREATED / AI CREATED / TOP THREE MEMBER.

## 9. Important restrictions

- Never allow more than two legs.
- Never show unavailable odds as selectable.
- Never change locked selections after games start.
- Never allow duplicate Coin deductions.
- Never overwrite another member's selections.
- Never delete historical results.
- Preserve the existing AI challenge approval process.
- Preserve Top Three Ranked Member privileges and existing ranking rules.
- Keep all existing Black Label AI systems operational.

## 10. Build and testing instructions

Before implementation, inspect:
- Existing Coin economy and ledger.
- Orbit progression.
- Existing ladder and AI challenge systems.
- Available player prop markets and odds.
- Game schedules and settlement.
- Member permissions and database structure.

Build on a feature branch. Do not change production, MY SETTINGS or existing bots.

Test:
1. Creating a ladder costs exactly 50 Coins.
2. Following a member ladder costs exactly 50 Coins.
3. Following an AI ladder costs exactly 50 Coins.
4. No ladder can exceed two legs.
5. Members can only select available game odds.
6. Orbit-qualified member ladders become public.
7. Members can independently customise their own followed ladders.
8. One free daily edit is enforced correctly.
9. Selections lock at game start.
10. Creator and follower results remain independent.
11. No duplicate Coin deductions occur.

Do not merge or deploy without my explicit approval.

## FINAL PRODUCT RULE

Every eligible member gets the opportunity to create their own ladder or follow another member's or AI's ladder for 50 virtual Coins.

Qualifying member ladders that pass Orbit become public.

Every participating member gets one free daily opportunity to change their own player prop selections before the games start, with a maximum of two legs and only using odds available in the game.

The system must preserve individual selections, individual results and a complete transaction and edit history.

One important distinction: I have specified the daily free edit as one edit window per member, per ladder, per day. That means a member can change both legs during that one window, rather than paying or using another edit for each leg.
