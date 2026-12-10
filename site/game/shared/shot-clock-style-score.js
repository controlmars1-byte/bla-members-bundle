import { SHOT_CLOCK_TICKS } from "./shot-clock-challenge.js";

export const PRACTICE_STYLES = Object.freeze({
  swish:Object.freeze({name:"Swish",difficulty:1}),
  bank:Object.freeze({name:"Bank",difficulty:2}),
  crossover:Object.freeze({name:"Crossover",difficulty:3}),
});

export function practiceScore(verifiedStyles, remainingTicks, completed) {
  const earned = Object.keys(PRACTICE_STYLES).filter(s => verifiedStyles.has(s));
  const difficulty = earned.reduce((sum,s)=>sum+PRACTICE_STYLES[s].difficulty,0);
  const bounded = Number.isFinite(remainingTicks) ? Math.min(SHOT_CLOCK_TICKS,Math.max(0,remainingTicks)) : 0;
  const timeBonus = completed ? Math.floor(bounded) : 0;
  // One more unique style outranks every possible difficulty and time bonus.
  // At equal variety, one difficulty point outweighs the full 24-second bonus.
  return { styles:earned.length, earned, difficulty, timeBonus,
    total:earned.length*12_000+difficulty*(SHOT_CLOCK_TICKS+1)+timeBonus };
}
