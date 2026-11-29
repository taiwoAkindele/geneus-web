export const themeOptions = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const;

type ThemePreference = (typeof themeOptions)[number]['value'];

const storageKey = 'geneus.theme';
const subscribers = new Set<() => void>();
let preference: ThemePreference = 'system';
let systemTheme: MediaQueryList | undefined;

const parsePreference = (value: string | null): ThemePreference =>
  value === 'light' || value === 'dark' ? value : 'system';

const applyTheme = () => {
  const dark = preference === 'dark' || (preference === 'system' && systemTheme?.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', dark ? '#101d18' : '#f6f8f7');
};

const publishPreference = (next: ThemePreference) => {
  preference = next;
  applyTheme();
  subscribers.forEach((subscriber) => subscriber());
};

export const initializeTheme = () => {
  if (systemTheme) {
    return;
  }

  systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
  let storage: Storage | undefined;
  let saved: string | null = null;

  try {
    storage = window.localStorage;
    saved = storage.getItem(storageKey);
  } catch {
    // Storage can be unavailable on a shared or restricted browser.
  }

  publishPreference(parsePreference(saved));
  systemTheme.addEventListener('change', applyTheme);
  window.addEventListener('storage', (event) => {
    if (event.storageArea === storage && (event.key === storageKey || event.key === null)) {
      publishPreference(parsePreference(event.newValue));
    }
  });
};

export const getThemePreference = () => preference;

export const subscribeThemePreference = (subscriber: () => void) => {
  subscribers.add(subscriber);

  return () => {
    subscribers.delete(subscriber);
  };
};

export const setThemePreference = (value: string) => {
  initializeTheme();
  const next = parsePreference(value);

  try {
    window.localStorage.setItem(storageKey, next);
  } catch {
    // Apply the choice for this page even when it cannot be saved.
  }

  publishPreference(next);
};
