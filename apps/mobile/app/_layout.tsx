import { useEffect, useMemo, useState } from "react";
import { Stack, Link, router, usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { SessionProvider, useSession } from "../src/session";
import { LanguageProvider, useI18n, type Locale } from "../src/i18n";
import {
  ThemeProvider,
  useTheme,
  font,
  space,
  radius,
  breakpoints,
  type ThemeColors,
  type ThemePreference,
} from "../src/theme";
import { Icon, type IconName } from "../src/icons";
import { ScalePressable } from "../src/motion";
import { NotificationBell } from "../src/NotificationBell";
import {
  UnreadNotificationsProvider,
  unreadNotificationDescriptionId,
  unreadNotificationText,
  useUnreadNotifications,
} from "../src/unreadNotifications";
import { supabase } from "../src/client";
import { Button, ErrorText, useAction } from "../src/ui";

const links = [
  {
    href: "/" as const,
    vi: "Khám phá",
    en: "Explore",
    icon: "search" as IconName,
  },
  {
    href: "/report/mine" as const,
    vi: "Tin của tôi",
    en: "My posts",
    icon: "documents" as IconName,
  },
  {
    href: "/claims" as const,
    vi: "Yêu cầu",
    en: "Claims",
    icon: "handshake" as IconName,
  },
  {
    href: "/notifications" as const,
    vi: "Thông báo",
    en: "Alerts",
    icon: "bell" as IconName,
  },
  {
    href: "/account" as const,
    vi: "Tài khoản",
    en: "Account",
    icon: "user" as IconName,
  },
];

function WebThemePolish() {
  const { colors, isDark } = useTheme();
  const { locale } = useI18n();

  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    if (!document.getElementById("lostlink-fonts-v2")) {
      const link = document.createElement("link");
      link.id = "lostlink-fonts-v2";
      link.rel = "stylesheet";
      link.href =
        "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Lora:wght@500;600&family=Playfair+Display:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap";
      document.head.appendChild(link);
    }

    let style = document.getElementById(
      "lostlink-surface-css",
    ) as HTMLStyleElement | null;
    if (!style) {
      style = document.createElement("style");
      style.id = "lostlink-surface-css";
      document.head.appendChild(style);
    }
    document.documentElement.lang = locale;
    document.documentElement.style.colorScheme = isDark ? "dark" : "light";
    style.textContent = `
      @keyframes ll-ambient-drift {
        0% { transform: translate3d(0, 0, 0) scale(1); }
        50% { transform: translate3d(28px, 14px, 0) scale(1.04); }
        100% { transform: translate3d(0, 0, 0) scale(1); }
      }
      html, body, #root {
        background-color: ${colors.bg};
        color: ${colors.ink};
        transition: background-color 240ms cubic-bezier(0.25, 1, 0.5, 1), color 240ms cubic-bezier(0.25, 1, 0.5, 1);
      }
      body::before {
        content: "";
        position: fixed;
        inset: -8%;
        pointer-events: none;
        z-index: 0;
        background: radial-gradient(760px circle at 20% 10%, ${isDark ? "rgba(255,255,255,0.032)" : "rgba(20,20,19,0.024)"}, transparent 68%);
        animation: ll-ambient-drift 26s ease-in-out infinite;
      }
      body, input, textarea, button {
        font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        -webkit-font-smoothing: antialiased;
      }
      a, [role="button"], [role="link"] {
        cursor: pointer;
        transition: background-color 180ms cubic-bezier(0.25, 1, 0.5, 1),
                    border-color 180ms cubic-bezier(0.25, 1, 0.5, 1),
                    box-shadow 220ms cubic-bezier(0.16, 1, 0.3, 1),
                    transform 220ms cubic-bezier(0.16, 1, 0.3, 1),
                    opacity 160ms ease;
      }
      img, svg {
        transition: transform 280ms cubic-bezier(0.16, 1, 0.3, 1),
                    opacity 200ms ease;
      }
      ::selection { background: ${colors.greenSoft}; color: ${colors.ink}; }
      input, textarea { caret-color: ${colors.ink}; }
      input:focus, textarea:focus { outline: none; }
      ::-webkit-scrollbar { width: 7px; height: 7px; }
      ::-webkit-scrollbar-track { background: transparent; }
      ::-webkit-scrollbar-thumb { background: ${colors.line}; border-radius: 3px; }
      ::-webkit-scrollbar-thumb:hover { background: ${colors.inputLine}; }
      @media (prefers-reduced-motion: reduce) {
        *, *::before, *::after {
          animation-duration: 0.01ms !important;
          animation-iteration-count: 1 !important;
          transition-duration: 0.01ms !important;
        }
      }
    `;
  }, [colors, isDark, locale]);

  return null;
}

function LanguageSwitcher({ compact }: { compact: boolean }) {
  const { colors } = useTheme();
  const { locale, setLocale, toggleLocale, tr } = useI18n();
  const [hoveredCode, setHoveredCode] = useState<string | null>(null);

  if (compact) {
    return (
      <ScalePressable
        scaleTo={0.96}
        accessibilityRole="button"
        accessibilityLabel={tr("Đổi sang tiếng Anh", "Switch to Vietnamese")}
        onPress={toggleLocale}
        style={{
          height: 32,
          minWidth: 34,
          paddingHorizontal: 7,
          borderRadius: radius.sm,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.card,
          borderWidth: 1,
          borderColor: colors.line,
        }}
      >
        <Text
          style={{
            fontFamily: font.mono,
            fontSize: 11,
            fontWeight: "700",
            color: colors.ink,
          }}
        >
          {locale.toUpperCase()}
        </Text>
      </ScalePressable>
    );
  }

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.line,
        borderRadius: radius.sm,
        padding: 2,
        gap: 2,
      }}
    >
      {(["vi", "en"] as Locale[]).map((code) => {
        const active = locale === code;
        const hovered = hoveredCode === code;
        return (
          <Pressable
            key={code}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={
              code === "vi" ? "Tiếng Việt (VN)" : "English (EN)"
            }
            onPress={() => setLocale(code)}
            onHoverIn={() => setHoveredCode(code)}
            onHoverOut={() => setHoveredCode(null)}
            style={{
              height: 26,
              paddingHorizontal: 8,
              borderRadius: radius.xs,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: active
                ? colors.surfaceHover
                : hovered
                  ? colors.surface
                  : "transparent",
            }}
          >
            <Text
              style={{
                fontFamily: font.mono,
                fontSize: 11,
                fontWeight: active ? "700" : "500",
                color: active || hovered ? colors.ink : colors.muted,
              }}
            >
              {code === "vi" ? "VN" : "EN"}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const themeModes: {
  key: ThemePreference;
  icon: IconName;
  label: string;
}[] = [
  { key: "light", icon: "sun", label: "Giao diện sáng" },
  { key: "system", icon: "monitor", label: "Theo hệ thống" },
  { key: "dark", icon: "moon", label: "Giao diện tối" },
];

function ThemeSwitcher({ compact }: { compact: boolean }) {
  const { colors, isDark, preference, setPreference, toggleTheme } = useTheme();
  const { tr } = useI18n();
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  if (compact) {
    return (
      <ScalePressable
        scaleTo={0.96}
        accessibilityRole="button"
        accessibilityLabel={
          isDark
            ? tr("Chuyển sang giao diện sáng", "Switch to light theme")
            : tr("Chuyển sang giao diện tối", "Switch to dark theme")
        }
        onPress={toggleTheme}
        style={{
          width: 32,
          height: 32,
          borderRadius: radius.sm,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.line,
        }}
      >
        <Icon name={isDark ? "sun" : "moon"} size={14} color={colors.ink} />
      </ScalePressable>
    );
  }

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.line,
        borderRadius: radius.sm,
        padding: 2,
        gap: 2,
      }}
    >
      {themeModes.map((m) => {
        const active = preference === m.key;
        const hovered = hoveredKey === m.key;
        return (
          <Pressable
            key={m.key}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={m.label}
            onPress={() => setPreference(m.key)}
            onHoverIn={() => setHoveredKey(m.key)}
            onHoverOut={() => setHoveredKey(null)}
            style={{
              width: 26,
              height: 26,
              borderRadius: radius.xs,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: active
                ? colors.surfaceHover
                : hovered
                  ? colors.surface
                  : "transparent",
            }}
          >
            <Icon
              name={m.icon}
              size={13}
              color={active || hovered ? colors.ink : colors.muted}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

function NavigationLink({
  item,
  mobile = false,
  unreadCount = 0,
}: {
  item: (typeof links)[number];
  mobile?: boolean;
  unreadCount?: number;
}) {
  const { colors } = useTheme();
  const { tr } = useI18n();
  const nav = useNavStyles(colors);
  const path = usePathname();
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  const label = tr(item.vi, item.en);
  const mobileBell = mobile && item.href === "/notifications";
  const selected =
    item.href === "/"
      ? path === "/"
      : path.startsWith(item.href) ||
        (item.href === "/claims" && path.startsWith("/claim/"));

  return (
    <Link href={item.href} asChild>
      <Pressable
        accessibilityRole="link"
        accessibilityState={{ selected }}
        accessibilityLabel={label}
        aria-describedby={
          Platform.OS === "web" && mobileBell && unreadCount > 0
            ? unreadNotificationDescriptionId
            : undefined
        }
        accessibilityHint={
          mobileBell && unreadCount > 0
            ? unreadNotificationText(unreadCount, tr)
            : undefined
        }
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={StyleSheet.flatten([
          mobile ? nav.mobileLink : nav.desktopTab,
          !mobile && selected && nav.desktopTabActive,
          !mobile &&
            !selected &&
            hovered && { borderBottomColor: colors.inputLine },
          mobile && selected && { backgroundColor: colors.surface },
          pressed && { opacity: 0.72 },
        ])}
      >
        {mobileBell ? (
          <NotificationBell
            count={unreadCount}
            size={18}
            color={selected ? colors.ink : colors.muted}
          />
        ) : mobile ? (
          <Icon
            name={item.icon}
            size={18}
            color={selected ? colors.ink : colors.muted}
          />
        ) : null}
        <Text
          style={{
            fontSize: mobile ? 11.5 : 13.5,
            lineHeight: 18,
            fontWeight: selected ? "600" : "500",
            color: selected || hovered ? colors.ink : colors.muted,
          }}
        >
          {label}
        </Text>
      </Pressable>
    </Link>
  );
}

function Header() {
  const { session } = useSession();
  const { count } = useUnreadNotifications();
  const { colors } = useTheme();
  const { tr } = useI18n();
  const nav = useNavStyles(colors);
  const { width } = useWindowDimensions();
  const path = usePathname();
  const compact = width < breakpoints.desktop;
  const veryNarrow = width < breakpoints.mobile;
  const adminAtNarrowWidth = path === "/admin" && veryNarrow;
  const [addHovered, setAddHovered] = useState(false);
  const [addPressed, setAddPressed] = useState(false);
  const [brandHovered, setBrandHovered] = useState(false);
  const [bellHovered, setBellHovered] = useState(false);
  const [userHovered, setUserHovered] = useState(false);

  const rawName = session
    ? String(
        session.user.user_metadata.display_name ||
          session.user.email?.split("@")[0] ||
          "user",
      )
    : "";
  const initial = rawName ? rawName.slice(0, 1).toUpperCase() : "";
  const handle = session?.user.email
    ? `@${session.user.email.split("@")[0]}`
    : "";

  return (
    <SafeAreaView edges={["top"]} style={nav.header}>
      <View
        style={[
          nav.headerInner,
          { paddingHorizontal: compact ? space.lg : space.xxl },
        ]}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 24 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: space.sm,
            }}
          >
            {compact && path !== "/" && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={tr("Quay lại", "Back")}
                style={({ pressed }) => [
                  nav.back,
                  pressed && { backgroundColor: colors.surface },
                ]}
                onPress={() =>
                  router.canGoBack() ? router.back() : router.replace("/")
                }
              >
                <Icon name="arrowLeft" size={16} color={colors.ink} />
              </Pressable>
            )}
            <Link href="/" asChild>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={tr(
                  "LostLink · Trang chủ",
                  "LostLink · Home",
                )}
                onHoverIn={() => setBrandHovered(true)}
                onHoverOut={() => setBrandHovered(false)}
                style={nav.brand}
              >
                <View
                  style={[
                    nav.brandMark,
                    brandHovered && { transform: [{ scale: 1.07 }] },
                  ]}
                >
                  <Text style={nav.brandMonogram}>L</Text>
                </View>
                {width >= 350 && <Text style={nav.brandText}>LostLink</Text>}
              </Pressable>
            </Link>
          </View>

          {!compact && session && (
            <View style={nav.desktopLinks}>
              {links.map((item) => (
                <NavigationLink key={item.href} item={item} />
              ))}
            </View>
          )}
        </View>

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
          }}
        >
          {session ? (
            <>
              {!adminAtNarrowWidth && (
                <ScalePressable
                  scaleTo={0.98}
                  accessibilityRole="button"
                  accessibilityLabel={tr("Đăng tin", "New Post")}
                  onPress={() => router.push("/report/new")}
                  onHoverIn={() => setAddHovered(true)}
                  onHoverOut={() => setAddHovered(false)}
                  onPressIn={() => setAddPressed(true)}
                  onPressOut={() => setAddPressed(false)}
                  style={StyleSheet.flatten([
                    nav.add,
                    veryNarrow && { width: 36, paddingHorizontal: 0 },
                    (addHovered || addPressed) && {
                      backgroundColor: colors.greenHover,
                    },
                  ])}
                >
                  <Icon name="plus" size={13} color={colors.onPrimary} />
                  {!veryNarrow && (
                    <Text style={nav.addText}>
                      {tr("Đăng tin", "New Post")}
                    </Text>
                  )}
                </ScalePressable>
              )}

              <LanguageSwitcher compact={veryNarrow} />
              <ThemeSwitcher compact={veryNarrow} />

              {!compact && (
                <Link href="/notifications" asChild>
                  <Pressable
                    accessibilityRole="link"
                    accessibilityLabel={tr("Mở thông báo", "Open alerts")}
                    aria-describedby={
                      Platform.OS === "web" && count > 0
                        ? unreadNotificationDescriptionId
                        : undefined
                    }
                    accessibilityHint={
                      count > 0 ? unreadNotificationText(count, tr) : undefined
                    }
                    onHoverIn={() => setBellHovered(true)}
                    onHoverOut={() => setBellHovered(false)}
                    style={StyleSheet.flatten([
                      nav.iconSquare,
                      bellHovered && {
                        backgroundColor: colors.surfaceHover,
                        borderColor: colors.inputLine,
                      },
                    ])}
                  >
                    <NotificationBell
                      count={count}
                      size={14}
                      color={bellHovered ? colors.ink : colors.muted}
                    />
                  </Pressable>
                </Link>
              )}

              <Link href="/account" asChild>
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={tr("Mở tài khoản", "Open account")}
                  onHoverIn={() => setUserHovered(true)}
                  onHoverOut={() => setUserHovered(false)}
                  style={StyleSheet.flatten([
                    nav.userBadge,
                    userHovered && {
                      backgroundColor: colors.surfaceHover,
                      borderColor: colors.inputLine,
                    },
                  ])}
                >
                  <View style={nav.userInitialBox}>
                    <Text
                      style={{
                        color: colors.ink,
                        fontWeight: "700",
                        fontSize: 11,
                        fontFamily: font.mono,
                      }}
                    >
                      {initial}
                    </Text>
                  </View>
                  {!compact && Boolean(handle) && (
                    <Text
                      style={{
                        color: colors.ink,
                        fontSize: 12.5,
                        fontWeight: "500",
                        maxWidth: 130,
                      }}
                      numberOfLines={1}
                    >
                      {handle}
                    </Text>
                  )}
                </Pressable>
              </Link>
            </>
          ) : (
            <>
              <LanguageSwitcher compact={veryNarrow} />
              <ThemeSwitcher compact={veryNarrow} />
              <Link href="/auth" asChild>
                <Pressable
                  accessibilityRole="link"
                  onHoverIn={() => setAddHovered(true)}
                  onHoverOut={() => setAddHovered(false)}
                  style={StyleSheet.flatten([
                    nav.add,
                    addHovered && { backgroundColor: colors.greenHover },
                  ])}
                >
                  <Text style={nav.addText}>{tr("Đăng nhập", "Sign in")}</Text>
                  <Icon
                    name="arrowUpRight"
                    size={13}
                    color={colors.onPrimary}
                  />
                </Pressable>
              </Link>
            </>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

function AdminHeader() {
  const { session } = useSession();
  const { colors } = useTheme();
  const { tr } = useI18n();
  const { width } = useWindowDimensions();
  const nav = useNavStyles(colors);
  const signOut = useAction();
  return (
    <SafeAreaView edges={["top"]} style={nav.header}>
      <View style={[nav.headerInner, { paddingHorizontal: space.lg }]}>
        <View style={nav.brand}>
          <Icon name="shield" size={18} color={colors.emerald} />
          <Text style={nav.brandText}>LostLink</Text>
        </View>
        {session && (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: space.sm,
            }}
          >
            <ThemeSwitcher compact={width < breakpoints.mobile} />
            <Button
              title={tr("Đăng xuất", "Sign out")}
              secondary
              loading={signOut.busy}
              minHeight={44}
              onPress={() =>
                signOut.run(async () => {
                  const { error } = await supabase.auth.signOut({
                    scope: "local",
                  });
                  if (error) throw error;
                })
              }
            />
          </View>
        )}
      </View>
      <ErrorText error={signOut.error} />
    </SafeAreaView>
  );
}

function Navigation() {
  const { session } = useSession();
  const { count } = useUnreadNotifications();
  const { colors, isDark } = useTheme();
  const nav = useNavStyles(colors);
  const { width } = useWindowDimensions();
  const path = usePathname();
  const adminPage = Platform.OS === "web" && path === "/admin";
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style={isDark ? "light" : "dark"} />
      <WebThemePolish />
      <Stack
        screenOptions={{
          header: () => <Header />,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        {Platform.OS === "web" && (
          <Stack.Screen
            name="admin"
            options={{ header: () => <AdminHeader /> }}
          />
        )}
      </Stack>
      {session &&
        !adminPage &&
        width < breakpoints.desktop &&
        path !== "/auth" && (
          <SafeAreaView edges={["bottom"]} style={nav.bottom}>
            <View style={nav.bottomInner}>
              {links.map((item) => (
                <NavigationLink
                  key={item.href}
                  item={item}
                  mobile
                  unreadCount={item.href === "/notifications" ? count : 0}
                />
              ))}
            </View>
          </SafeAreaView>
        )}
    </View>
  );
}

export default function Layout() {
  return (
    <LanguageProvider>
      <ThemeProvider>
        <SessionProvider>
          <UnreadNotificationsProvider>
            <Navigation />
          </UnreadNotificationsProvider>
        </SessionProvider>
      </ThemeProvider>
    </LanguageProvider>
  );
}

function useNavStyles(c: ThemeColors) {
  return useMemo(
    () =>
      StyleSheet.create({
        header: {
          backgroundColor: c.bg,
          borderBottomWidth: 1,
          borderBottomColor: c.line,
        },
        headerInner: {
          width: "100%",
          maxWidth: 1240,
          alignSelf: "center",
          minHeight: 56,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: space.sm,
        },
        brand: {
          flexDirection: "row",
          alignItems: "center",
          gap: 9,
          minHeight: 40,
        },
        brandMark: {
          width: 24,
          height: 24,
          borderRadius: 5,
          backgroundColor: c.green,
          alignItems: "center",
          justifyContent: "center",
        },
        brandMonogram: {
          fontSize: 13.5,
          fontWeight: "800",
          color: c.onPrimary,
          fontFamily: font.mono,
          lineHeight: 16,
        },
        brandText: {
          fontSize: 16.5,
          fontWeight: "700",
          letterSpacing: -0.35,
          color: c.ink,
        },
        desktopLinks: {
          flexDirection: "row",
          alignItems: "stretch",
          gap: 18,
          height: 56,
        },
        desktopTab: {
          justifyContent: "center",
          paddingHorizontal: 2,
          borderBottomWidth: 2,
          borderBottomColor: "transparent",
        },
        desktopTabActive: {
          borderBottomColor: c.ink,
        },
        mobileLink: {
          flex: 1,
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 3,
          paddingHorizontal: space.xs,
          borderRadius: radius.sm,
          minHeight: 50,
        },
        add: {
          height: 32,
          backgroundColor: c.green,
          borderRadius: radius.sm,
          paddingHorizontal: 12,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 5,
        },
        addText: {
          fontSize: 12.5,
          fontWeight: "600",
          color: c.onPrimary,
          lineHeight: 17,
        },
        iconSquare: {
          width: 32,
          height: 32,
          borderRadius: radius.sm,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: c.card,
          borderWidth: 1,
          borderColor: c.line,
        },
        userBadge: {
          height: 32,
          paddingHorizontal: 6,
          paddingRight: 10,
          borderRadius: radius.sm,
          flexDirection: "row",
          alignItems: "center",
          gap: 7,
          backgroundColor: c.card,
          borderWidth: 1,
          borderColor: c.line,
        },
        userInitialBox: {
          width: 20,
          height: 20,
          borderRadius: 4,
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.inputLine,
          alignItems: "center",
          justifyContent: "center",
        },
        back: {
          width: 32,
          height: 32,
          borderRadius: radius.sm,
          borderWidth: 1,
          borderColor: c.line,
          alignItems: "center",
          justifyContent: "center",
        },
        bottom: {
          backgroundColor: c.card,
          borderTopWidth: 1,
          borderTopColor: c.line,
        },
        bottomInner: {
          flexDirection: "row",
          padding: 6,
          gap: 4,
          maxWidth: 600,
          width: "100%",
          alignSelf: "center",
        },
      }),
    [c],
  );
}
