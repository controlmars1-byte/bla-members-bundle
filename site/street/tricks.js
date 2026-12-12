// LOL NBA Street — trick catalogue and trigger rules (pure, DOM-free).
// detectTrick(ctx) maps the player's situation + the buttons pressed to exactly one trick (or null).

export const TRICK_CATEGORIES = Object.freeze(["acrobatics", "wall", "dunk", "bank", "defense"]);

export const TRICKS = Object.freeze({
  // Acrobatics & Backflips
  "standing-backflip-dodge": { name: "Standing Backflip Dodge", category: "acrobatics", hype: 8 },
  "backflip-fadeaway":       { name: "Backflip Fadeaway",       category: "acrobatics", hype: 14 },
  "flip-layup-360":          { name: "360° Flip Layup",         category: "acrobatics", hype: 12 },
  // Wall Runs & Parkour
  "horizontal-wall-run":     { name: "Horizontal Wall Run",     category: "wall", hype: 10 },
  "vertical-wall-climb":     { name: "Vertical Wall-Climb Launch", category: "wall", hype: 12 },
  "corner-post-kickoff":     { name: "Corner-Post Kick-Off",    category: "wall", hype: 12 },
  // Slam Dunks
  "wall-to-rim-alley-oop":   { name: "Wall-to-Rim Alley-Oop",   category: "dunk", hype: 20 },
  "double-clutch-windmill":  { name: "Double-Clutch Windmill",  category: "dunk", hype: 16 },
  "cage-rattler-power-dunk": { name: "Cage-Rattler Power Dunk", category: "dunk", hype: 15 },
  "backflip-tomahawk":       { name: "Backflip Tomahawk",       category: "dunk", hype: 22 },
  // Cage-Bank Shots & Passes
  "fence-bank-self-pass":    { name: "Fence-Bank Self-Pass",    category: "bank", hype: 9 },
  "corner-ricochet-jumper":  { name: "Corner-Ricochet Jumper",  category: "bank", hype: 14 },
  "roof-drop-lob":           { name: "Roof-Drop Lob",           category: "bank", hype: 12, geometryBonus: 6 },
  // Defense Counters
  "wall-intercept-block":    { name: "Wall-Intercept Block",    category: "defense", hype: 12 },
  "air-stuff":               { name: "Air-Stuff",               category: "defense", hype: 10 },
  "hype-strip-steal":        { name: "Hype-Strip Steal",        category: "defense", hype: 8, stripsHype: 15 },
});

export const TRICK_IDS = Object.freeze(Object.keys(TRICKS));

// ctx: { hasBall, defending, airborne, onWall, wallMode, nearCorner, nearRim, outside,
//        lastBounce ("wall"|"corner"|"roof"|null), opponentShooting, opponentHasBall,
//        input: { trick, shoot, pass, jump } }
export function detectTrick(ctx = {}) {
  const i = ctx.input || {};
  if (ctx.defending) {
    if (!i.trick && !i.jump) return null;
    if (ctx.onWall && ctx.opponentShooting) return "wall-intercept-block";
    if (ctx.airborne && ctx.opponentShooting) return "air-stuff";
    if (ctx.opponentHasBall && i.trick) return "hype-strip-steal";
    return null;
  }
  if (ctx.hasBall) {
    if (i.shoot) {
      if (ctx.onWall && ctx.nearRim) return "wall-to-rim-alley-oop";
      if (ctx.nearRim && ctx.airborne && i.trick) return ctx.flipped ? "backflip-tomahawk" : "double-clutch-windmill";
      if (ctx.nearRim && ctx.airborne) return "cage-rattler-power-dunk";
      if (ctx.nearRim && i.trick) return "flip-layup-360";
      if (ctx.lastBounce === "corner") return "corner-ricochet-jumper";
      if (i.trick) return "backflip-fadeaway";
      return null; // plain shot, no trick
    }
    if (i.pass) {
      if (ctx.lastBounce === "roof" || ctx.lobToRoof) return "roof-drop-lob";
      if (ctx.selfPass) return "fence-bank-self-pass";
      return null;
    }
  }
  if (i.trick) {
    if (ctx.nearCorner) return "corner-post-kickoff";
    if (ctx.onWall) return ctx.wallMode === "vertical" ? "vertical-wall-climb" : "horizontal-wall-run";
    if (!ctx.airborne) return "standing-backflip-dodge";
  }
  return null;
}

export function trickHype(id) {
  const t = TRICKS[id];
  if (!t) return 0;
  return t.hype + (t.geometryBonus || 0);
}
