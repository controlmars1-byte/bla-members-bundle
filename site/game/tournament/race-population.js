// Population policy counts every character in a field, including both kinds
// of AI. Only ordinary AI places can be replaced by joining members.
export const POPULATION_BOUNDS = Object.freeze({
  minFieldSize: 30,
  maxFieldSize: 100,
  minMinionPercent: 40,
});
export const POPULATION_DEFAULTS = Object.freeze({ fieldSize: 30, minions: 12, memberLimit: 18 });

const integer = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
const invalid = () => { throw new RangeError("Invalid race population"); };

export function minimumMinions(fieldSize) {
  if (!integer(fieldSize, POPULATION_BOUNDS.minFieldSize, POPULATION_BOUNDS.maxFieldSize)) invalid();
  return Math.ceil(fieldSize * POPULATION_BOUNDS.minMinionPercent / 100);
}

export function normalizeRacePopulation(raw = {}) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) invalid();
  const fieldSize = raw.fieldSize === undefined ? POPULATION_DEFAULTS.fieldSize : raw.fieldSize;
  const minimum = minimumMinions(fieldSize);
  const minions = raw.minions === undefined ? minimum : raw.minions;
  // At least one member place must remain for the host. A smaller explicit
  // member limit leaves additional ordinary AI in the same fixed-size field.
  if (!integer(minions, minimum, fieldSize - 1)) invalid();
  const memberLimit = raw.memberLimit === undefined ? fieldSize - minions : raw.memberLimit;
  if (!integer(memberLimit, 1, fieldSize - minions)) invalid();
  return Object.freeze({ fieldSize, minions, memberLimit, minionPercent: minions * 100 / fieldSize });
}

export function racePopulationView(settings, members) {
  if (!integer(members, 0, settings.memberLimit)) invalid();
  return {
    ...settings,
    members,
    aiRacers: settings.fieldSize - settings.minions - members,
  };
}
