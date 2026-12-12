import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Platform, useColorScheme } from "react-native";

export type ThemeMode = "light" | "dark";
export type ThemePreference = "light" | "dark" | "system";

/**
 * Charcoal Monochrome Dark Theme (Default — Editorial / DevNest utilitarian aesthetic)
 * Off-black matte surfaces, crisp 1px structural borders, high-contrast monochrome CTAs,
 * and muted pastel/earthy spot accents.
 */
export const darkColors = {
  ink: "#f3f3f2",
  muted: "#8f8f95",
  green: "#f3f3f2",
  greenHover: "#dcdcdb",
  greenSoft: "#1f1f23",
  onPrimary: "#111113",
  bg: "#0d0d0e",
  surface: "#18181b",
  surfaceHover: "#222226",
  line: "#242428",
  inputLine: "#313136",
  red: "#e57373",
  redSoft: "#261618",
  redBorder: "#3f2023",
  amber: "#e2b34c",
  amberDot: "#e2b34c",
  amberSoft: "#211c12",
  amberBorder: "#382e1a",
  emerald: "#65c48c",
  emeraldSoft: "#132219",
  emeraldBorder: "#1f3829",
  card: "#131315",
  placeholder: "#696970",
  focus: "#d4d4d8",
  overlayBg: "rgba(19, 19, 21, 0.92)",
  shadowColor: "#000000",
  aiBorder: "#2d2d33",
  aiBg: "#19191d",
  avatarBg: "#1f1f23",
  avatarInk: "#e4e4e7",
  ownBubbleSub: "rgba(17, 17, 19, 0.72)",
  dotPattern: "rgba(255, 255, 255, 0.055)",
};

/**
 * Warm Bone Editorial Light Theme (minimalist-ui specification)
 * Off-white warm bone canvas, crisp #e5e4df 1px borders, #141413 charcoal primary actions,
 * and desaturated spot pastels.
 */
export const lightColors: typeof darkColors = {
  ink: "#141413",
  muted: "#6e6d68",
  green: "#141413",
  greenHover: "#2c2c2a",
  greenSoft: "#ecebe6",
  onPrimary: "#ffffff",
  bg: "#f7f6f3",
  surface: "#f0efeb",
  surfaceHover: "#e6e4df",
  line: "#e4e3de",
  inputLine: "#d2d0ca",
  red: "#9f2f2d",
  redSoft: "#fdebec",
  redBorder: "#f2c9cb",
  amber: "#956400",
  amberDot: "#b7791f",
  amberSoft: "#fbf3db",
  amberBorder: "#ebdcb0",
  emerald: "#346538",
  emeraldSoft: "#edf3ec",
  emeraldBorder: "#cfe0cd",
  card: "#ffffff",
  placeholder: "#8a8984",
  focus: "#141413",
  overlayBg: "rgba(255, 255, 255, 0.94)",
  shadowColor: "#141413",
  aiBorder: "#dcdad3",
  aiBg: "#f3f2ee",
  avatarBg: "#ecebe6",
  avatarInk: "#2f3437",
  ownBubbleSub: "rgba(255, 255, 255, 0.76)",
  dotPattern: "rgba(20, 20, 19, 0.055)",
};

export type ThemeColors = typeof darkColors;

/** Default dark charcoal palette export for static fallbacks. */
export const colors = darkColors;

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  section: 48,
};

/**
 * Sharp, utilitarian architectural radii (minimalist-ui: 4-6px buttons/tags, 8-10px cards).
 * `pill` is intentionally capped at 6px so all legacy badges/buttons render crisp & professional.
 */
export const radius = {
  xs: 4,
  sm: 6,
  control: 7,
  card: 10,
  pill: 6,
};

export const font = {
  serif:
    Platform.OS === "web"
      ? '"Playfair Display", "Lora", Georgia, serif'
      : "serif",
  sans:
    Platform.OS === "web"
      ? '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
      : undefined,
  mono:
    Platform.OS === "web"
      ? '"JetBrains Mono", "SFMono-Regular", Consolas, monospace'
      : Platform.OS === "ios"
        ? "Menlo"
        : "monospace",
};

export const breakpoints = {
  mobile: 560,
  tablet: 840,
  desktop: 1040,
  wide: 1200,
};

const STORAGE_KEY = "lostlink.theme.v2";

type ThemeContextValue = {
  mode: ThemeMode;
  preference: ThemePreference;
  isDark: boolean;
  colors: ThemeColors;
  setPreference: (next: ThemePreference) => void;
  toggleTheme: () => void;
};

const ThemeContext = createContext<ThemeContextValue>({
  mode: "dark",
  preference: "dark",
  isDark: true,
  colors: darkColors,
  setPreference: () => {},
  toggleTheme: () => {},
});

function readInitialWebPreference(): ThemePreference {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "light" || saved === "dark" || saved === "system") {
        return saved;
      }
    } catch {
      // Ignore storage access errors.
    }
  }
  return "dark";
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>(
    readInitialWebPreference,
  );

  useEffect(() => {
    if (Platform.OS === "web") return;
    let active = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (
          active &&
          (saved === "light" || saved === "dark" || saved === "system")
        ) {
          setPreferenceState(saved);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    if (Platform.OS === "web" && typeof window !== "undefined") {
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Ignore storage quota errors.
      }
    } else {
      AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
    }
  }, []);

  const mode: ThemeMode =
    preference === "system"
      ? systemScheme === "light"
        ? "light"
        : "dark"
      : preference;

  const toggleTheme = useCallback(() => {
    setPreference(mode === "dark" ? "light" : "dark");
  }, [mode, setPreference]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      preference,
      isDark: mode === "dark",
      colors: mode === "dark" ? darkColors : lightColors,
      setPreference,
      toggleTheme,
    }),
    [mode, preference, setPreference, toggleTheme],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
