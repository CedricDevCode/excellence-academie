import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { fetchSiteConfig } from '../utils/api';

export type ThemeMode = 'light' | 'dark' | 'system';
export type ColorPreset = 'gold' | 'emerald' | 'blue' | 'violet' | 'rose' | 'orange' | 'slate';
export type Density = 'compact' | 'comfortable' | 'spacious';
export type LayoutMode = 'sidebar' | 'sidebar-mini' | 'sidebar-compact' | 'sidebar-float' | 'topnav' | 'topnav-hybrid';
export type ContainerMode = 'fluid' | 'boxed';
export type Direction = 'ltr' | 'rtl';
export type Locale = 'fr' | 'en' | 'de';
export type DemoRole = 'admin' | 'editor' | 'viewer' | 'moderator';

type PreferencesState = {
  theme: ThemeMode;
  color: ColorPreset;
  density: Density;
  layout: LayoutMode;
  container: ContainerMode;
  direction: Direction;
  locale: Locale;
  demoRole: DemoRole;
  sidebarCollapsed: boolean;
  customizeOpen: boolean;
  siteLogo: string;
};

type PreferencesContextValue = PreferencesState & {
  resolvedTheme: 'light' | 'dark';
  setTheme: (value: ThemeMode) => void;
  setColor: (value: ColorPreset) => void;
  setDensity: (value: Density) => void;
  setLayout: (value: LayoutMode) => void;
  setContainer: (value: ContainerMode) => void;
  setDirection: (value: Direction) => void;
  setLocale: (value: Locale) => void;
  setDemoRole: (value: DemoRole) => void;
  setSidebarCollapsed: (value: boolean) => void;
  setCustomizeOpen: (value: boolean) => void;
  toggleTheme: () => void;
  setSiteLogo: (value: string) => void;
  reset: () => void;
};

const STORAGE = {
  theme: 'apex-theme',
  color: 'apex-color-preset',
  density: 'apex-density',
  layout: 'apex-layout',
  container: 'apex-container',
  direction: 'apex-direction',
  locale: 'ea-locale',
  sidebarCollapsed: 'apex-sidebar-collapsed',
};

const DEFAULTS: PreferencesState = {
  theme: 'system',
  color: 'emerald',
  density: 'comfortable',
  layout: 'sidebar',
  container: 'fluid',
  direction: 'ltr',
  locale: 'fr',
  demoRole: 'admin',
  sidebarCollapsed: false,
  customizeOpen: false,
  siteLogo: '/images/logo%20exacademy.jpeg',
};

const THEMES: ThemeMode[] = ['light', 'dark', 'system'];
const COLORS: ColorPreset[] = ['gold', 'emerald', 'blue', 'violet', 'rose', 'orange', 'slate'];
const DENSITIES: Density[] = ['compact', 'comfortable', 'spacious'];
const LAYOUTS: LayoutMode[] = ['sidebar', 'sidebar-mini', 'sidebar-compact', 'sidebar-float', 'topnav', 'topnav-hybrid'];
const CONTAINERS: ContainerMode[] = ['fluid', 'boxed'];
const DIRECTIONS: Direction[] = ['ltr', 'rtl'];
const LOCALES: Locale[] = ['fr', 'en', 'de'];
const ROLES: DemoRole[] = ['admin', 'editor', 'viewer', 'moderator'];

function readStored<T extends string>(key: string, fallback: T, allowed: readonly T[]): T {
  try {
    const value = localStorage.getItem(key) as T | null;
    return value && allowed.includes(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    return undefined;
  }
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>(() => readStored(STORAGE.theme, DEFAULTS.theme, THEMES));
  const [color, setColor] = useState<ColorPreset>(() => readStored(STORAGE.color, DEFAULTS.color, COLORS));
  const [density, setDensity] = useState<Density>(() => readStored(STORAGE.density, DEFAULTS.density, DENSITIES));
  const [layout, setLayout] = useState<LayoutMode>(() => readStored(STORAGE.layout, DEFAULTS.layout, LAYOUTS));
  const [container, setContainer] = useState<ContainerMode>(() => readStored(STORAGE.container, DEFAULTS.container, CONTAINERS));
  const [direction, setDirection] = useState<Direction>(() => readStored(STORAGE.direction, DEFAULTS.direction, DIRECTIONS));
  const [locale, setLocale] = useState<Locale>(() => readStored(STORAGE.locale, DEFAULTS.locale, LOCALES));
  const [demoRole, setDemoRole] = useState<DemoRole>(DEFAULTS.demoRole);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem(STORAGE.sidebarCollapsed) === '1';
    } catch {
      return false;
    }
  });
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [siteLogo, setSiteLogo] = useState<string>(DEFAULTS.siteLogo);
  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false,
  );

  useEffect(() => {
    fetchSiteConfig()
      .then((data) => {
        const logo = data?.content?.branding?.logo;
        if (typeof logo === 'string' && logo.trim()) setSiteLogo(logo);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!window.matchMedia) return;
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    query.addEventListener?.('change', handler);
    return () => query.removeEventListener?.('change', handler);
  }, []);

  const resolvedTheme: 'light' | 'dark' = theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
    document.documentElement.style.colorScheme = resolvedTheme;
    document.documentElement.classList.toggle('dark', resolvedTheme === 'dark');
  }, [resolvedTheme]);

  useEffect(() => {
    document.documentElement.dataset.colorPreset = color;
    store(STORAGE.color, color);
  }, [color]);

  useEffect(() => store(STORAGE.theme, theme), [theme]);
  useEffect(() => store(STORAGE.density, density), [density]);
  useEffect(() => store(STORAGE.layout, layout), [layout]);
  useEffect(() => store(STORAGE.container, container), [container]);
  useEffect(() => {
    document.documentElement.dir = direction;
    document.documentElement.classList.toggle('dir-rtl', direction === 'rtl');
    document.documentElement.classList.toggle('dir-ltr', direction === 'ltr');
    store(STORAGE.direction, direction);
  }, [direction]);

  useEffect(() => {
    document.documentElement.classList.toggle('density-compact', density === 'compact');
    document.documentElement.classList.toggle('density-comfortable', density === 'comfortable');
    document.documentElement.classList.toggle('density-spacious', density === 'spacious');
  }, [density]);
  useEffect(() => {
    document.documentElement.lang = locale;
    store(STORAGE.locale, locale);
  }, [locale]);
  useEffect(() => store(STORAGE.sidebarCollapsed, sidebarCollapsed ? '1' : '0'), [sidebarCollapsed]);

  const toggleTheme = useCallback(() => {
    setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
  }, [resolvedTheme]);

  const reset = useCallback(() => {
    setTheme(DEFAULTS.theme);
    setColor(DEFAULTS.color);
    setDensity(DEFAULTS.density);
    setLayout(DEFAULTS.layout);
    setContainer(DEFAULTS.container);
    setDirection(DEFAULTS.direction);
    setLocale(DEFAULTS.locale);
    setSidebarCollapsed(DEFAULTS.sidebarCollapsed);
  }, []);

  const value = useMemo<PreferencesContextValue>(
    () => ({
      theme,
      color,
      density,
      layout,
      container,
      direction,
      locale,
      demoRole,
      sidebarCollapsed,
      customizeOpen,
      siteLogo,
      resolvedTheme,
      setTheme,
      setColor,
      setDensity,
      setLayout,
      setContainer,
      setDirection,
      setLocale,
      setDemoRole,
      setSidebarCollapsed,
      setCustomizeOpen,
      setSiteLogo,
      toggleTheme,
      reset,
    }),
    [
      theme,
      color,
      density,
      layout,
      container,
      direction,
      locale,
      demoRole,
      sidebarCollapsed,
      customizeOpen,
      siteLogo,
      resolvedTheme,
      toggleTheme,
      reset,
    ],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences() {
  const context = useContext(PreferencesContext);
  if (!context) throw new Error('usePreferences must be used within PreferencesProvider');
  return context;
}
