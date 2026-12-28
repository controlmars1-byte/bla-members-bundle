// LOLNBA — the four racers a member picks from (pick: true), then the other karts and heads that fill the field. Made-up names, teams, numbers and colours.
// No real player names, nicknames, puns on real names, faces, team or brand marks.
// Shared by client (rendering + picker) and server (validation of the chosen id).

export const CHARACTERS = Object.freeze([
  { id: "glow-cap",    name: "Glow Cap",    role: "The Mushroom", team: "Moonlight Forest", number: 42, skin: "#e2d4ff", accent: "#14b8a6", feature: "wide-eyes", hair: "bun", pick: true },
  { id: "pip-pop",     name: "Pip Pop",     team: "Bubble Buggy Club",  number: 5,  skin: "#8a5235", accent: "#ec4899", feature: "wide-eyes",  hair: "bun" },
  { id: "nix-orbit",   name: "Nix Orbit",   role: "The Alien",  pick: true, team: "Outer Space Hoops",  number: 51, skin: "#2dd4bf", accent: "#7c3aed", feature: "wide-eyes",  hair: "bald" },
  { id: "hex-drift",   name: "Hex Drift",   role: "The Reaper", pick: true, team: "Midnight Carpets",   number: 13, skin: "#94a3b8", accent: "#6d28d9", feature: "square-jaw", hair: "mohawk" },
  { id: "zest-puffer", name: "Zest Puffer", role: "The Chef",   pick: true, team: "Hot Kitchen Racing", number: 8,  skin: "#a855c7", accent: "#ef4444", feature: "chubby-cheeks", hair: "flat-top" },
  { id: "bloop",    name: "Bloop",    team: "Puddle City Splashers", number: 0,  skin: "#f6b84b", accent: "#2563eb", feature: "giant-grin",   hair: "flat-top" },
  { id: "rimble",   name: "Rimble",   team: "Rimrock Rattlers",      number: 44, skin: "#73d5c8", accent: "#dc2626", feature: "unibrow",      hair: "mohawk" },
  { id: "pogo",     name: "Pogo",     team: "Bounce Boulevard",      number: 7,  skin: "#a78bfa", accent: "#16a34a", feature: "tall-head",    hair: "bun" },
  { id: "zippa",    name: "Zippa",    team: "Lightning Lane",        number: 11, skin: "#f58c9e", accent: "#eab308", feature: "wide-eyes",    hair: "spikes" },
  { id: "munch",    name: "Munch",    team: "Snackbar Sixers",       number: 99, skin: "#8fc46b", accent: "#7c3aed", feature: "chubby-cheeks", hair: "bald" },
  { id: "bonk",     name: "Bonk",     team: "Backboard Bruisers",    number: 1,  skin: "#83b8ef", accent: "#f97316", feature: "square-jaw",   hair: "buzz" },
  { id: "wobbles",  name: "Wobbles",  team: "Jelly Court Jumpers",   number: 23, skin: "#ffb4a2", accent: "#0ea5e9", feature: "sleepy-eyes",  hair: "afro" },
  { id: "sprocket", name: "Sprocket", team: "Gearbox Grinders",      number: 88, skin: "#c7d2fe", accent: "#f43f5e", feature: "goggles",      hair: "headband" },
]);

// The order they stand in on the start screen.
export const PICKS = Object.freeze(["glow-cap", "nix-orbit", "zest-puffer", "hex-drift"].map((id) => CHARACTERS.find((c) => c.id === id)));

export const CHARACTER_IDS = new Set(CHARACTERS.map((c) => c.id));

export function characterById(id) {
  return CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
}
