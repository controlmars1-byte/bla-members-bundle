// Original, renderer-independent paint and jersey-number configuration.
const SEGMENTS = Object.freeze([
  "abcdef", "bc", "abged", "abgcd", "fgbc",
  "afgcd", "afgecd", "abc", "abcdefg", "abfgcd",
]);
const STROKES = {
  a: [0, 0.10, 0.091, 0.019], b: [0.046, 0.055, 0.019, 0.074],
  c: [0.046, -0.055, 0.019, 0.074], d: [0, -0.10, 0.091, 0.019],
  e: [-0.046, -0.055, 0.019, 0.074], f: [-0.046, 0.055, 0.019, 0.074],
  g: [0, 0, 0.091, 0.019],
};

export function courtKartStyle({ accent, number } = {}) {
  const paint = typeof accent === "string" && /^#[a-f0-9]{6}$/i.test(accent)
    ? accent.toLowerCase() : "#2563eb";
  const jersey = Number.isInteger(number) && number >= 0 && number <= 99 ? number : 0;
  return { paint, jersey, key: paint + ":" + jersey };
}

export function rearJerseyStrokes(jersey) {
  const digits = String(courtKartStyle({ number: jersey }).jersey);
  return [...digits].flatMap((digit, i) => [...SEGMENTS[Number(digit)]].map((segment) => {
    const [x, y, w, h] = STROKES[segment];
    // The camera is behind the kart: world X is negative toward screen-right.
    return [(i - (digits.length - 1) / 2) * -0.138 - x, y, w, h];
  }));
}
