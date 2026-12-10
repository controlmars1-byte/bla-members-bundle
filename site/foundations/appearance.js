// Device-local appearance only; never writes to the member settings API.
export const APPEARANCE_KEY = 'ck.foundations.appearance.v1';
const browserStorage = () => globalThis.localStorage;
const themeOf = value => {
  if (value === 'glass') return 'glass';
  if (value === 'pro' || value === 'classic') return 'pro'; // Migrate the parked prototype's legacy value.
  return 'neon';
};

export function currentAppearance(root) {
  return themeOf(root.dataset.ckAppearance);
}

export function restoreAppearance(root, getStorage = browserStorage) {
  let choice;
  try { choice = getStorage()?.getItem(APPEARANCE_KEY); } catch {}
  root.dataset.ckAppearance = themeOf(choice);
  return currentAppearance(root);
}

export function chooseAppearance(root, value, getStorage = browserStorage) {
  const theme = themeOf(value);
  root.dataset.ckAppearance = theme;
  try {
    const storage = getStorage();
    if (!storage) return { theme, saved: false };
    storage.setItem(APPEARANCE_KEY, theme);
    return { theme, saved: true };
  } catch { return { theme, saved: false }; }
}
