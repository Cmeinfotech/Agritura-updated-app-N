import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {createContext, useContext, useEffect, useMemo} from 'react';

export type ThemeMode = 'light' | 'dark';

type ThemeColors = {
  background: string;
  surface: string;
  surfaceSoft: string;
  border: string;
  text: string;
  textMuted: string;
  primary: string;
  icon: string;
  danger: string;
};

type ThemeContextValue = {
  mode: ThemeMode;
  colors: ThemeColors;
  setMode: (mode: ThemeMode) => void;
  toggleMode: () => void;
};

const THEME_KEY = 'app_theme_mode';

const lightColors: ThemeColors = {
  background: '#F6F8F3',
  surface: '#FFFFFF',
  surfaceSoft: '#E8F4EE',
  border: '#D4E1D9',
  text: '#153224',
  textMuted: '#5B7163',
  primary: '#1D7A43',
  icon: '#6A7D71',
  danger: '#D61F3A'
};

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({children}: {children: React.ReactNode}) {
  useEffect(() => {
    AsyncStorage.setItem(THEME_KEY, 'light').catch(() => {});
  }, []);

  const setMode = (_nextMode: ThemeMode) => {
    AsyncStorage.setItem(THEME_KEY, 'light').catch(() => {});
  };

  const toggleMode = () => {
    AsyncStorage.setItem(THEME_KEY, 'light').catch(() => {});
  };

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode: 'light',
      colors: lightColors,
      setMode,
      toggleMode
    }),
    []
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return context;
}
