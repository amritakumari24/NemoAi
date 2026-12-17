export type ThemeMode = 'dark' | 'light';

export interface ThemeColors {
  background: string;
  card: string;
  primary: string;
  accent: string;
  text: string;
  secondaryText: string;
  border: string;
  subtle: string;
  danger: string;
  success: string;
  errorBackground: string;
  successBackground: string;
  onPrimary: string;
  overlay: string;
  input: string;
}

export interface AppTheme {
  mode: ThemeMode;
  colors: ThemeColors;
}

export const themeTokens: Record<ThemeMode, ThemeColors> = {
  dark: {
    background: '#101B2A',
    card: '#17283A',
    primary: '#65A9FF',
    accent: '#5DE0A1',
    text: '#F5F8FC',
    secondaryText: '#A8B8CA',
    border: '#2A3D52',
    subtle: '#20334A',
    danger: '#FF8D91',
    success: '#5DE0A1',
    errorBackground: '#352A35',
    successBackground: '#18372F',
    onPrimary: '#0A1A2B',
    overlay: 'rgba(4, 12, 21, 0.72)',
    input: '#132337',
  },
  light: {
    background: '#F6F8FC',
    card: '#FFFFFF',
    primary: '#2878E5',
    accent: '#24B47E',
    text: '#192536',
    secondaryText: '#65758B',
    border: '#DFE6EF',
    subtle: '#EBF1F8',
    danger: '#B93845',
    success: '#176B4D',
    errorBackground: '#FCEDEE',
    successBackground: '#E8F6EF',
    onPrimary: '#FFFFFF',
    overlay: 'rgba(15, 29, 47, 0.48)',
    input: '#FFFFFF',
  },
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radii = {
  sm: 10,
  md: 16,
  lg: 22,
  pill: 999,
} as const;
