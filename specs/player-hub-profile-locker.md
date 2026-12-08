This is a great direction for COURT KINGZ. I would turn every member's account into their own Basketball Player Hub — part gaming profile, part virtual wallet, part NBA collectible locker room.

The idea is that members don't just play games. They build their own basketball identity, collect players, earn Coins, unlock achievements and customise their character.

Here is the full prompt for Claude.

# CLAUDE BUILD PROMPT — COURT KINGZ MEMBER WALLET, PLAYER PROFILE & AVATAR CUSTOMISATION

## PROJECT
COURT KINGZ — Every Game Has A King.

I want to upgrade the existing COURT KINGZ members area and make it feel like a fun, interactive basketball gaming universe.

This is an addition to the existing platform, NOT a rebuild.

First inspect the existing repository, membership system, database, authentication, wallet/account structure, game components and design system. Understand how everything currently works before making changes.

Preserve all existing working functionality.

## 1. MEMBER COIN WALLET 🪙

Every registered member must have their own personal Coins wallet.

Display their total available Coins prominently on their member dashboard.

Design requirements:
- Large, playful basketball-inspired typography.
- Bright blue font colour for the Coins balance.
- Include a 🪙 coin emoji.
- Animated coin counter when the balance changes.
- A fun visual coin balance card.
- Show lifetime Coins earned.
- Show Coins spent.
- Show Coins currently available.
- Show recent Coins transactions.

Example:

🪙 MY COURT KINGZ WALLET

12,500 COINS

🏆 Lifetime earned: 18,000
🛍️ Coins spent: 5,500
💰 Available balance: 12,500

Members should be able to earn Coins from eligible games, achievements, challenges, competitions and platform rewards.

IMPORTANT:
- Coins are virtual in-game currency.
- Every member must have an individual wallet linked to their authenticated account.
- Never allow members to change their balance manually.
- All transactions must be validated server-side.
- Prevent duplicate rewards, negative balances and unauthorised transfers.
- Maintain a proper transaction history.
- Do not introduce real-money gambling or cash withdrawals.
- Do not confuse Coins with any cryptocurrency or blockchain wallet.

## 2. PERSONAL MEMBER PROFILE 🏀

Every member gets their own basketball identity page.

Include:

- Username / basketball nickname.
- Custom profile avatar.
- Member level.
- Total Coins.
- Games played.
- Games won.
- Achievements unlocked.
- Favourite NBA player.
- Collectible player cards.
- Current player outfit.
- Challenge history.
- Win streak.
- Member since date.

Make this feel like a basketball superstar profile rather than a boring account settings page.

Allow members to view other members' public profiles, achievements and collectible cards while protecting private account information.

## 3. CUSTOM AVATAR CREATOR 😎

Create a fun avatar customisation system inspired by Snapchat Bitmoji.

Members should be able to create a cartoon basketball character that represents them.

Customisation options:

- Different hairstyles.
- Hair colours.
- Skin-tone options.
- Eye styles.
- Eyebrows.
- Facial expressions.
- Smiles.
- Glasses.
- Hats.
- Headbands.
- Earrings.
- Facial hair.
- Basketball jerseys.
- Basketball shorts.
- Socks.
- Basketball shoes.
- Accessories.

Allow members to change their avatar whenever they want.

Include different facial expressions and fun basketball poses.

Examples:
- Laughing.
- Smirking.
- Shocked.
- Celebrating a win.
- Angry after a missed shot.
- Swag pose.
- Championship celebration.

Make the avatar visually appealing, colourful and cartoon-based.

Do not copy Snapchat's proprietary artwork. Create an original COURT KINGZ avatar system.

## 4. NBA PLAYER COLLECTIBLE CARDS ⭐

Create a collectible NBA player card system.

Members can purchase and collect cartoon-style basketball player cards using Coins.

Example players and character concepts:

- Stephen Curry — cartoon three-point shooting chef, with a playful CHEF CURRY theme.
- Victor Wembanyama — alien-inspired basketball superstar character.
- LeBron James — King-themed basketball superstar.
- Luka Dončić — clutch magician.
- Giannis Antetokounmpo — Greek Freak powerhouse.
- Nikola Jokić — Joker-themed basketball character.

These should be original cartoon interpretations, not copied photographs or existing trading card designs.

Each collectible card should include:
- Player name.
- Team.
- Position.
- Cartoon illustration.
- Card rarity.
- Special ability or fun description.
- Collection number.
- Coin purchase price.
- Ownership status.

Rarity examples:
- Common.
- Rare.
- Epic.
- Legendary.
- King Edition.

Members should have a collection section in their profile showing all their acquired cards.

Allow members to feature their favourite card on their profile.

IMPORTANT: Use properly licensed imagery, approved artwork or original character illustrations. Do not use NBA logos, team logos, player likenesses or protected branding without appropriate rights.

## 5. PLAYER CLOTHING & ACCESSORY STORE 👕

Build a virtual basketball clothing shop.

Members can spend their Coins to purchase clothing and accessories for their custom avatar.

Categories:

JERSEYS
- Basketball jerseys.
- Home and away styles.
- Retro-inspired jerseys.
- Custom COURT KINGZ jerseys.

SHOES
- Basketball sneakers.
- High-top shoes.
- Colour variations.
- Special edition sneakers.

ACCESSORIES
- Headbands.
- Wristbands.
- Chains.
- Sunglasses.
- Caps.
- Backpacks.

SPECIAL OUTFITS
- Alien-inspired Wemby-style outfit.
- Chef-inspired basketball outfit.
- King championship outfit.
- Streetball outfit.
- All-Star outfit.
- Golden championship outfit.

Every item should have:
- Product image or visual preview.
- Name.
- Coin price.
- Rarity.
- Purchase button.
- Owned / not owned status.

Members should be able to preview clothing on their avatar before purchasing.

Once purchased, the item belongs to their account permanently unless the item is specifically marked as a limited-use item.

Allow members to equip and remove items whenever they want.

## 6. ACHIEVEMENTS & TROPHY ROOM 🏆

Create a personal achievement room for every member.

Examples:

🏀 FIRST BUCKET — Play your first game.

🔥 ON FIRE — Win three games in a row.

🎯 SNIPER — Complete a three-pointer challenge.

👑 COURT KING — Win a major competition.

💰 COIN COLLECTOR — Earn your first 10,000 Coins.

🌟 ALL-STAR — Unlock a special achievement.

🃏 CARD COLLECTOR — Collect five NBA player cards.

👟 FRESH KICKS — Purchase your first pair of basketball shoes.

🏆 CHAMPION — Win a tournament.

Display:
- Locked achievements.
- Unlocked achievements.
- Achievement descriptions.
- Unlock dates.
- Coin rewards where applicable.

Make unlocking an achievement exciting with animations and celebrations.

## 7. MEMBER LOCKER ROOM

Create a dedicated section called MY LOCKER ROOM.

This is where members can:
- View their avatar.
- Change clothing.
- Change accessories.
- View owned NBA cards.
- View their trophies.
- See their level.
- Change their featured player card.
- Preview their basketball character.

Make this feel like walking into your own personal basketball locker room.

## 8. COIN ECONOMY & MONETISATION

Build the architecture so COURT KINGZ can introduce additional virtual items and premium experiences later.

Potential revenue opportunities:
- Premium avatar clothing.
- Exclusive player card collections.
- Limited-edition accessories.
- Special avatar animations.
- VIP member cosmetic items.
- Seasonal basketball collections.
- Exclusive championship outfits.

Keep the free-to-join experience intact.

Members should be able to earn Coins through eligible gameplay, not just purchases.

Keep the Coins economy separate from any real-money payment system.

Do not introduce paid randomised card packs, gambling mechanics or cash-out functionality.

## 9. DASHBOARD DESIGN

The member dashboard should feel like a modern basketball gaming experience.

Use:
- Playful basketball typography.
- Blue Coins balance.
- Bright, energetic colours.
- Basketball-inspired graphics.
- Smooth animations.
- Rounded cards.
- Large visual player avatars.
- Interactive buttons.
- Responsive mobile-first design.

Suggested dashboard layout:

TOP:
Member avatar | Username | Member level

COIN WALLET:
🪙 Large blue Coins balance

MIDDLE:
My Player | My NBA Cards | Achievements

LOWER:
My Locker Room | Clothing Store | Recent Activity

NAVIGATION:
- Home
- Play Games
- Challenges
- My Wallet
- My Profile
- My Locker Room
- NBA Card Collection
- Shop
- Achievements

Use the existing COURT KINGZ branding and slogan:

EVERY GAME HAS A KING.

## 10. DATABASE & TECHNICAL REQUIREMENTS

Before implementation, inspect the existing database and authentication architecture.

Build on existing tables and services wherever possible.

Every member must have their own persistent:
- Coin wallet.
- Transaction history.
- Avatar configuration.
- Owned clothing items.
- Owned player cards.
- Achievement records.
- Featured player card.
- Profile information.

Requirements:
- Use authenticated member IDs to associate all records.
- Server-side validation for all purchases.
- Atomic Coin deductions and rewards.
- Prevent duplicate purchases.
- Prevent duplicate achievement rewards.
- Protect member ownership records.
- Validate all inputs.
- Never trust client-side Coin balances.
- Ensure member data persists after logout and login.
- Include database migrations and appropriate indexes.
- Test mobile and desktop layouts.

## 11. DEVELOPMENT RULES

These are important.

1. Do not rebuild the COURT KINGZ website.
2. Do not replace the existing authentication system.
3. Do not break existing member accounts.
4. Do not overwrite existing games or challenge systems.
5. Do not create a second Coins economy if one already exists.
6. Integrate with existing Coins functionality where available.
7. Do not invent database structures before inspecting the current schema.
8. Keep existing game functionality operational.
9. Use reusable components.
10. Build in stages and test each stage.

If an existing feature already performs part of this functionality, extend it rather than creating a duplicate.

## 12. FIRST DELIVERY

Start by auditing the repository and presenting:

- Existing member account architecture.
- Existing Coins implementation.
- Existing database tables.
- Existing avatar/profile functionality.
- Recommended integration approach.
- Files that will need changing.
- Potential conflicts or risks.

Then implement the first working version.

Priority order:

1. Member Coins wallet and dashboard balance.
2. Personal basketball profile.
3. Avatar creator.
4. My Locker Room.
5. NBA collectible player cards.
6. Clothing and accessory shop.
7. Achievements and trophy room.

Do not just produce mockups. Build functional features connected to the existing backend.

At the end, report:
- Files changed.
- Database migrations.
- Features completed.
- Tests performed.
- Outstanding work.
- Any functionality requiring licensed artwork or external assets.

The goal is to make COURT KINGZ feel like a fun basketball gaming universe where every member builds their own basketball identity, collects NBA-inspired characters, earns Coins, unlocks achievements and customises their own superstar.

**EVERY GAME HAS A KING.**

### What I would love to see visually

Here are four features that could make this particularly addictive in a good way.

![��������-FreeStyle2-�ٷ���վ-���������Ϸ](https://images.openai.com/static-rsc-4/K9WQOHqB2pXeGhhRzWJ4RL9D22G67Wc5F6W0e-FkLgxrHv8_Ad72c6QCXEai72pZkcteIvsGe5UAUm0mFARNu_xfnAgTOXxGTjR3rMRrMmONgOT1xhmNuesV0CJo1qjvLfYiBUueGnWI9Gd0rkGUjgPBJiK3psoQAwtkZgXpVJNiURQAoPgwwGT2YVTbqLST?purpose=fullsize)

1\. My Basketball Identity

Your own cartoon player, profile and stats.

![mo.co - Supercell Store](https://images.openai.com/static-rsc-4/GRPJ5hSkjvdjf7DoEktXJkWs9Se7n2RgiUBH6kkX0FKBRX2m0fDSf1OlQRV8pDAJ3iMFW0Mwg8PzUczIIrFAnCAyMwViJqHLXVliVd9tFAY1h9PMkfoIJ1QWEmHBknRVQD7RcqM_vdy5Q9TX7W-XoNusVxLw_-J7-a7GtNv1v1hW5A89tHPOTr3Khd_urEwF?purpose=fullsize)

2\. My Coins

Your balance, rewards and transaction history.

![2024/25 Panini Prizm Black Basketball Hobby Box
 – Trading Card Market](https://images.openai.com/static-rsc-4/GU_Wjjr4Pqb9cRVE2_xhL9-w22R0pS6e2kyFIHuSY3XW2PnktkKynDDfI4axDODhFgYCssP5dzn60JQBw44NT688KyhUlTYtnerkXVPoVT50T7sLngz2v1XJuZ6SVU0tjZcWttStbwNbcD-_acD1skwyd-AAFjvpwgDF5ufS2YB_Zdc-XqQ9RKMtM8PfG-_t?purpose=fullsize)

3\. NBA Card Collection

Collect cartoon basketball superstars.

![Dunkers 2 6.1 Free Download](https://images.openai.com/static-rsc-4/7asur_DY5fnCLL0kei0gh30Gm3iHWVoFprZF4bjM-2cQARxVRQuaQIHZaVXJ0p_wbVa7HNEELNfgO4sVG2TtytJb27Svk6u26EzReEHHCvFmzzRtFEWlJtDoFDIjnSrMN0Wqp8JyVTa10Uu0lk716cQZVDuZs85ULB5LqnvxkoWbgFgQSEZRFenMVE53B26l?purpose=fullsize)

4\. My Locker Room

Dress up your player and show off your style.

### One extra idea: make members want to show off

Introduce KING STATUS LEVELS.

| Level | Status       |
| ----- | ------------ |
| 1     | Rookie       |
| 2     | Streetballer |
| 3     | All-Star     |
| 4     | Superstar    |
| 5     | Hall of Fame |
| 6     | Court King   |

Members earn XP through playing games, completing challenges and unlocking achievements.

Their avatar, profile and special cosmetic rewards can evolve as they level up.

My biggest recommendation: Make the avatar and locker room the centre of the experience. Members should feel like they're building their own NBA superstar, not simply managing an account.

This also gives COURT KINGZ a reason for members to return every day, even when they're not playing a competition.
