import { create } from 'zustand';
import { persist, createJSONStorage, StateStorage } from 'zustand/middleware';
import { getAppRoot } from './bridge';
import { MirroredVtopTheme, writeMirroredVtopTheme } from './vtopThemeMirror';
import { QuickLink } from '../types/vtop';
import {
  createScheme,
  applyScheme,
  Hct,
  vibrant,
  tonalSpot,
  expressive,
  content,
  fidelity,
  fruitSalad,
  rainbow,
  neutral,
  monochrome,
  type SchemeFactory,
} from 'material/theme';

const hexToArgb = (hex: string): number => {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  return (0xff000000 | parseInt(full, 16)) >>> 0;
};

const argbToHex = (argb: number): string =>
  '#' + (argb & 0xffffff).toString(16).padStart(6, '0');

export type ColorSchemeStyle =
  | 'vibrant'
  | 'tonal'
  | 'expressive'
  | 'content'
  | 'fidelity'
  | 'fruitSalad'
  | 'rainbow'
  | 'neutral'
  | 'monochrome';

export interface AppSettings {
  defaultView: 'modern' | 'legacy';
  themeMode: 'dark' | 'light' | 'amoled' | 'auto';
  vtopThemeMode: 'same' | 'dark' | 'light' | 'amoled' | 'none';
  accentColor:
    | 'grey'
    | 'red'
    | 'orange'
    | 'yellow'
    | 'green'
    | 'blue'
    | 'purple'
    | 'pink'
    | 'cyan'
    | 'indigo'
    | 'lime'
    | 'monochrome';
  colorSchemeStyle?: ColorSchemeStyle;
  blurCgpa: boolean;
  pureBlack: boolean;
  pinnedLinks: QuickLink[];
  use24HourTime: boolean;
  timeFormat?: '24h' | '12h' | '12h-ampm';
  animationScale: '1x' | '0.5x' | '0x';
  calendarClassColor: string;
  calendarEventColor: string;
  timetableMode: 'weekly' | 'slot' | 'consolidated' | 'fullMonth';
  fontScale: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  defaultView: 'modern',
  themeMode: 'auto',
  vtopThemeMode: 'same',
  accentColor: 'blue',
  colorSchemeStyle: 'vibrant',
  blurCgpa: false,
  pureBlack: false,
  use24HourTime: false,
  timeFormat: '12h',
  animationScale: '1x',
  calendarClassColor: 'blue',
  calendarEventColor: 'blue',
  timetableMode: 'weekly',
  fontScale: 100,

  pinnedLinks: [
    { title: 'Time Table', url: 'studenttimetable', category: 'Core' },
    { title: 'Marks', url: 'mark', category: 'Core' },
    {
      title: 'Profile',
      url: 'studentprofileallview',
      category: 'System',
    },
  ],
};

/** Monet seed colors matching retop-app's Theme.kt / Monet.kt (SchemeVibrant). */
export const MATERIAL_ACCENTS: Record<string, string> = {
  blue: '#0056D2',
  red: '#BA1A1A',
  green: '#006D32',
  purple: '#6750A4',
  yellow: '#6B5E00',
  grey: '#5E5E62',
};

const SCHEME_VARIANTS: Record<ColorSchemeStyle, SchemeFactory> = {
  vibrant,
  tonal: tonalSpot,
  expressive,
  content,
  fidelity,
  fruitSalad,
  rainbow,
  neutral,
  monochrome,
};

function createMaterialScheme(
  seedHex: string,
  isDark: boolean,
  style: ColorSchemeStyle = 'vibrant',
) {
  return createScheme(seedHex, {
    variant: SCHEME_VARIANTS[style] || vibrant,
    mode: isDark ? 'dark' : 'light',
    contrast: 0,
  });
}

const resolveAccent = (colorKey: string): string =>
  MATERIAL_ACCENTS[colorKey] ||
  (colorKey && colorKey.startsWith('#') ? colorKey : MATERIAL_ACCENTS.blue);

// Tonal palette tones keep the same hue as the chosen accent, so light and dark
// containers stay in sync with the active theme instead of a fixed dark chip.
const accentTone = (
  colorKey: string,
  tone: number,
  fallback: string,
): string => {
  try {
    const seed = resolveAccent(colorKey);
    const scheme = createScheme(seed, { variant: tonalSpot, mode: 'dark' });
    return argbToHex(scheme.primaryPalette.tone(tone));
  } catch {
    return fallback;
  }
};

export const getMaterialThemeColor = (
  colorKey: string,
  isDark: boolean = true,
): string => accentTone(colorKey, isDark ? 30 : 90, resolveAccent(colorKey));

export const getMaterialOnThemeColor = (
  colorKey: string,
  isDark: boolean = true,
): string =>
  accentTone(colorKey, isDark ? 90 : 10, isDark ? '#ffffff' : '#000000');

/**
 * Material tonal chip: tinted container with the matching on-colour text.
 * Keeps pills (pending, submitted, course type) on the theme's palette
 * instead of fixed Tailwind colours.
 */
export const getMaterialChipStyle = (
  colorKey: string,
  isDark: boolean = true,
) => {
  const fg = getMaterialOnThemeColor(colorKey, isDark);
  return {
    backgroundColor: `color-mix(in srgb, ${fg} 16%, transparent)`,
    color: fg,
    borderColor: `color-mix(in srgb, ${fg} 32%, transparent)`,
  };
};

export const applyTheme = (settings: AppSettings) => {
  if (typeof document === 'undefined') return;
  // Teardown has handed the page back to VTOP. Late IDB reads and the
  // BroadcastChannel/matchMedia subscriptions must not re-darken it.
  if (window.__retopAborted) return;
  const root = getAppRoot();
  const offlineRoot = document.getElementById('offline-root');

  let appliedTheme: 'dark' | 'light' | 'amoled' = 'light';
  if (settings.themeMode === 'auto') {
    const systemDark =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    appliedTheme = systemDark
      ? settings.pureBlack
        ? 'amoled'
        : 'dark'
      : 'light';
  } else {
    appliedTheme = settings.themeMode;
    if (appliedTheme === 'dark' && settings.pureBlack) {
      appliedTheme = 'amoled';
    }
  }

  const isDark = appliedTheme === 'dark' || appliedTheme === 'amoled';
  const themeTargets = [
    root,
    offlineRoot && offlineRoot !== root ? offlineRoot : null,
  ].filter((el): el is HTMLElement => Boolean(el));

  for (const target of themeTargets) {
    target.setAttribute('data-theme', appliedTheme);
    target.setAttribute('data-theme-mode', isDark ? 'dark' : 'light');
  }

  const vtopTheme = settings.vtopThemeMode || 'same';
  const appliedVtopTheme: MirroredVtopTheme =
    vtopTheme === 'same' ? appliedTheme : vtopTheme;
  if (appliedVtopTheme === 'none') {
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-theme-mode');
  } else {
    document.documentElement.setAttribute('data-theme', appliedVtopTheme);
    document.documentElement.setAttribute(
      'data-theme-mode',
      appliedVtopTheme === 'light' ? 'light' : 'dark',
    );
  }

  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
    try {
      const p = chrome.runtime.sendMessage({
        action:
          appliedVtopTheme === 'dark' || appliedVtopTheme === 'amoled'
            ? 'INSERT_VTOP_DARK_CSS'
            : 'REMOVE_VTOP_DARK_CSS',
      });
      if (p && typeof (p as any).catch === 'function') {
        (p as any).catch(() => {});
      }
    } catch {}
  }

  // IndexedDB is too slow to answer during document_start. Mirror the resolved
  // value so the bootstrapper can apply it before VTOP's first paint.
  writeMirroredVtopTheme(appliedVtopTheme);

  const isMonochrome =
    settings.accentColor === 'grey' ||
    (settings as any).accentColor === 'monochrome' ||
    settings.colorSchemeStyle === 'monochrome';
  const baseColor =
    MATERIAL_ACCENTS[settings.accentColor] || MATERIAL_ACCENTS.blue;

  const hct = Hct.fromInt(hexToArgb(baseColor));
  const scheme = isMonochrome
    ? createMaterialScheme(baseColor, isDark, 'monochrome')
    : createMaterialScheme(
        baseColor,
        isDark,
        settings.colorSchemeStyle || 'vibrant',
      );

  // Let `material/theme` write the canonical `--mtrl-sys-color-*` tokens onto
  // every themed root so all `material` components pick up light/dark/accent.
  const allTargets = [...themeTargets, document.documentElement];
  for (const target of allTargets) {
    applyScheme(scheme, target, { prefix: 'mtrl' });
  }

  const primaryHex = isMonochrome
    ? isDark
      ? '#a1a1aa'
      : '#52525b'
    : argbToHex(scheme.primary);

  const docStyle = document.documentElement.style;
  for (const target of allTargets) {
    target.style.setProperty('--accent-base', primaryHex);
  }

  // The open loader lives in the light DOM, outside retop's themed root.
  const splash = document.getElementById('retop-open-loader');
  if (splash) {
    splash.style.setProperty('--accent-base', primaryHex);
    splash.style.setProperty(
      'background',
      appliedTheme === 'light' ? '#ffffff' : '#09090b',
      'important',
    );
  }

  // Dark text tone for accent-filled surfaces (login button). Tone 20 of the
  // accent hue stays legible on the light accent tones used in dark themes.
  const accentOnDark = argbToHex(Hct.from(hct.hue, hct.chroma, 20).toInt());
  for (const target of allTargets) {
    target.style.setProperty('--accent-on-dark', accentOnDark);
  }

  const makeTonal = (hex: string) => {
    const colorHct = Hct.fromInt(hexToArgb(hex));
    return {
      base: argbToHex(
        Hct.from(colorHct.hue, colorHct.chroma, isDark ? 80 : 40).toInt(),
      ),
      onBase: argbToHex(
        Hct.from(colorHct.hue, colorHct.chroma, isDark ? 20 : 100).toInt(),
      ),
      container: argbToHex(
        Hct.from(colorHct.hue, colorHct.chroma, isDark ? 30 : 90).toInt(),
      ),
      onContainer: argbToHex(
        Hct.from(colorHct.hue, colorHct.chroma, isDark ? 90 : 10).toInt(),
      ),
    };
  };

  const success = makeTonal('#22c55e');
  const warning = makeTonal('#f59e0b');
  const info = makeTonal('#0ea5e9');

  // Keep the default blue accent cohesive across secondary/tertiary roles
  // instead of Material Vibrant's lavender/purple hue rotation.
  const isDefaultBlue = !isMonochrome && settings.accentColor === 'blue';
  const makeBlueRole = (chroma: number, containerChroma: number) => ({
    base: argbToHex(Hct.from(hct.hue, chroma, isDark ? 80 : 40).toInt()),
    onBase: argbToHex(Hct.from(hct.hue, chroma, isDark ? 20 : 100).toInt()),
    container: argbToHex(
      Hct.from(hct.hue, containerChroma, isDark ? 30 : 90).toInt(),
    ),
    onContainer: argbToHex(
      Hct.from(hct.hue, containerChroma, isDark ? 90 : 10).toInt(),
    ),
  });
  const blueSecondary = isDefaultBlue ? makeBlueRole(24, 30) : null;
  const blueTertiary = isDefaultBlue ? makeBlueRole(36, 40) : null;

  const sysColors: Record<string, string> = {
    primary: argbToHex(scheme.primary),
    'on-primary': argbToHex(scheme.onPrimary),
    'primary-container': argbToHex(scheme.primaryContainer),
    'on-primary-container': argbToHex(scheme.onPrimaryContainer),
    secondary: blueSecondary?.base ?? argbToHex(scheme.secondary),
    'on-secondary': blueSecondary?.onBase ?? argbToHex(scheme.onSecondary),
    'secondary-container':
      blueSecondary?.container ?? argbToHex(scheme.secondaryContainer),
    'on-secondary-container':
      blueSecondary?.onContainer ?? argbToHex(scheme.onSecondaryContainer),
    tertiary: blueTertiary?.base ?? argbToHex(scheme.tertiary),
    'on-tertiary': blueTertiary?.onBase ?? argbToHex(scheme.onTertiary),
    'tertiary-container':
      blueTertiary?.container ?? argbToHex(scheme.tertiaryContainer),
    'on-tertiary-container':
      blueTertiary?.onContainer ?? argbToHex(scheme.onTertiaryContainer),
    error: argbToHex(scheme.error),
    'on-error': argbToHex(scheme.onError),
    'error-container': argbToHex(scheme.errorContainer),
    'on-error-container': argbToHex(scheme.onErrorContainer),
    background: argbToHex(scheme.background),
    'on-background': argbToHex(scheme.onBackground),
    surface: argbToHex(scheme.surface),
    'on-surface': argbToHex(scheme.onSurface),
    'surface-variant': argbToHex(scheme.surfaceVariant),
    'on-surface-variant': argbToHex(scheme.onSurfaceVariant),
    outline: argbToHex(scheme.outline),
    'outline-variant': argbToHex(scheme.outlineVariant),
    'inverse-surface': argbToHex(scheme.inverseSurface),
    'inverse-on-surface': argbToHex(scheme.inverseOnSurface),
    'inverse-primary': argbToHex(scheme.inversePrimary),
    'surface-dim': argbToHex(scheme.surfaceDim),
    'surface-bright': argbToHex(scheme.surfaceBright),
    'surface-container-lowest': argbToHex(scheme.surfaceContainerLowest),
    'surface-container-low': argbToHex(scheme.surfaceContainerLow),
    'surface-container': argbToHex(scheme.surfaceContainer),
    'surface-container-high': argbToHex(scheme.surfaceContainerHigh),
    'surface-container-highest': argbToHex(scheme.surfaceContainerHighest),
    success: success.base,
    'on-success': success.onBase,
    'success-container': success.container,
    'on-success-container': success.onContainer,
    warning: warning.base,
    'on-warning': warning.onBase,
    'warning-container': warning.container,
    'on-warning-container': warning.onContainer,
    info: info.base,
    'on-info': info.onBase,
    'info-container': info.container,
    'on-info-container': info.onContainer,
  };

  if (appliedTheme === 'amoled') {
    sysColors.background = '#000000';
    sysColors.surface = '#000000';
    sysColors['surface-variant'] = '#000000';
    sysColors['surface-container-lowest'] = '#000000';
    sysColors['surface-container-low'] = '#000000';
    sysColors['surface-container'] = '#000000';
    sysColors['surface-container-high'] = '#050505';
    sysColors['surface-container-highest'] = '#0a0a0a';
    sysColors.outline = '#27272a';
    sysColors['outline-variant'] = '#18181b';
  }

  const extendedTokens: Record<string, string> = {
    '--att-safe': success.base,
    '--att-text-safe': success.onBase,
    '--att-safe-container': success.container,
    '--att-on-safe-container': success.onContainer,

    '--att-warn': warning.base,
    '--att-text-warn': warning.onBase,
    '--att-warn-container': warning.container,
    '--att-on-warn-container': warning.onContainer,

    '--att-danger': argbToHex(scheme.error),
    '--att-text-danger': argbToHex(scheme.onError),
    '--att-danger-container': argbToHex(scheme.errorContainer),
    '--att-on-danger-container': argbToHex(scheme.onErrorContainer),

    '--color-success': success.base,
    '--color-warning': warning.base,
    '--color-error': argbToHex(scheme.error),
    '--color-info': info.base,
  };

  if (typeof settings.fontScale === 'number' && settings.fontScale > 0) {
    docStyle.fontSize = `${settings.fontScale}%`;
  }

  const animScaleMap: Record<string, string> = {
    '1x': '1',
    '0.5x': '0.5',
    '0x': '0',
  };
  const animScale = animScaleMap[settings.animationScale ?? '1x'] ?? '1';
  for (const target of allTargets) {
    target.style.setProperty('--anim-scale', animScale);
  }

  for (const [name, val] of Object.entries(sysColors)) {
    for (const target of allTargets) {
      target.style.setProperty(`--mtrl-sys-color-${name}`, val);
    }
  }

  for (const [name, val] of Object.entries(extendedTokens)) {
    for (const target of allTargets) {
      target.style.setProperty(name, val);
    }
  }
};

interface SettingsStore {
  settings: AppSettings;
  updateSetting: <K extends keyof AppSettings>(
    key: K,
    value: AppSettings[K],
  ) => void;
}

const encodeStorage = (str: string): string => {
  try {
    return 'enc_' + btoa(encodeURIComponent(str));
  } catch {
    return str;
  }
};

const decodeStorage = (str: string): string => {
  try {
    if (str && str.startsWith('enc_')) {
      return decodeURIComponent(atob(str.slice(4)));
    }
    return str;
  } catch {
    return str;
  }
};

import { get as idbGet, set as idbSet, del as idbDel } from 'idb-keyval';

const indexedDBSettingsStorage: StateStorage = {
  getItem: async (name: string): Promise<string | null> => {
    try {
      const rawVal = await idbGet(name);
      if (rawVal !== undefined && rawVal !== null) {
        const strVal =
          typeof rawVal === 'string' ? rawVal : JSON.stringify(rawVal);
        return decodeStorage(strVal);
      }
      // Fallback to chrome.storage.local so offline.html shares settings chosen on VTOP.
      if (
        typeof chrome !== 'undefined' &&
        chrome.runtime?.id &&
        chrome.storage?.local?.get
      ) {
        const stored = await new Promise<Record<string, any>>((resolve) => {
          chrome.storage.local.get([name], (items) => {
            if (chrome.runtime?.lastError) resolve({});
            else resolve(items || {});
          });
        });
        const extVal = stored[name];
        if (extVal !== undefined && extVal !== null) {
          const strVal =
            typeof extVal === 'string' ? extVal : JSON.stringify(extVal);
          return decodeStorage(strVal);
        }
      }
      return null;
    } catch {
      return null;
    }
  },
  setItem: async (name: string, value: string): Promise<void> => {
    try {
      const encoded = encodeStorage(value);
      await idbSet(name, encoded);
      if (
        typeof chrome !== 'undefined' &&
        chrome.runtime?.id &&
        chrome.storage?.local?.set
      ) {
        try {
          chrome.storage.local.set({ [name]: encoded }, () => {
            void chrome.runtime?.lastError;
          });
        } catch {}
      }
      if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
        try {
          const bc = new BroadcastChannel('retop_settings_channel');
          bc.postMessage({
            type: 'SETTINGS_CHANGED',
            key: name,
            value: encoded,
          });
          bc.close();
        } catch {}
      }
    } catch (e) {
      console.warn('[Settings] IDB write error', e);
    }
  },
  removeItem: async (name: string): Promise<void> => {
    try {
      await idbDel(name);
      await idbDel('retop_settings_obj');
    } catch {}
  },
};

let localUpdateTimer: any = null;
let isLocallyUpdating = false;

const setLocalUpdateLock = () => {
  isLocallyUpdating = true;
  if (localUpdateTimer) clearTimeout(localUpdateTimer);
  localUpdateTimer = setTimeout(() => {
    isLocallyUpdating = false;
  }, 1000);
};

export const useSettingsStore = create<SettingsStore>()(
  persist(
    (set, get) => ({
      settings: DEFAULT_SETTINGS,
      updateSetting: (key, value) => {
        setLocalUpdateLock();
        set((state) => {
          const newSettings = { ...state.settings, [key]: value };
          applyTheme(newSettings);
          return { settings: newSettings };
        });
      },
    }),
    {
      name: 'retop-settings',
      storage: createJSONStorage(() => indexedDBSettingsStorage),
      onRehydrateStorage: () => (state) => {
        if (state) {
          applyTheme(state.settings);
        }
      },
    },
  ),
);

export const useSettings = () => {
  return useSettingsStore();
};

if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
  try {
    const bc = new BroadcastChannel('retop_settings_channel');
    bc.onmessage = (event) => {
      if (isLocallyUpdating) return;
      if (event.data?.type === 'SETTINGS_CHANGED') {
        const raw = event.data.value;
        if (raw) {
          try {
            const decoded = decodeStorage(raw);
            const parsed = JSON.parse(decoded);
            const extracted =
              parsed?.state?.settings ||
              parsed?.settings ||
              (parsed?.defaultView ? parsed : null);
            if (extracted) {
              const current = useSettingsStore.getState().settings;
              if (JSON.stringify(current) !== JSON.stringify(extracted)) {
                useSettingsStore.setState({ settings: extracted });
                applyTheme(extracted);
              }
            }
          } catch (e) {
            console.error('Failed to sync settings cross-context', e);
          }
        }
      }
    };
  } catch {}
}

// "Auto" only resolves at apply time, so it must re-run when the OS flips.
if (typeof window !== 'undefined' && window.matchMedia) {
  window
    .matchMedia('(prefers-color-scheme: dark)')
    .addEventListener('change', () => {
      const settings = useSettingsStore.getState().settings;
      if (settings.themeMode !== 'auto') return;
      applyTheme(settings);
      // New object: components that read isDark via the store must re-render.
      useSettingsStore.setState({ settings: { ...settings } });
    });
}
