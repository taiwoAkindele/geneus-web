import { useSyncExternalStore } from 'react';
import { SelectField } from '@/ui';
import {
  getThemePreference,
  setThemePreference,
  subscribeThemePreference,
  themeOptions,
} from '@/theme';

export const ThemePreferenceField = () => {
  const preference = useSyncExternalStore(subscribeThemePreference, getThemePreference);

  return (
    <SelectField
      label="Appearance"
      options={themeOptions}
      value={preference}
      onChange={(event) => setThemePreference(event.target.value)}
    />
  );
};
