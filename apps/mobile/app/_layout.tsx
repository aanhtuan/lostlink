import { useEffect, useState } from "react";
import { Stack, Link, router, usePathname } from "expo-router";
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
import { colors, space, radius, breakpoints } from "../src/theme";
import { Icon, type IconName } from "../src/icons";

const links = [
  { href: "/" as const, label: "Khám phá", icon: "search" as IconName },
  { href: "/claims" as const, label: "Yêu cầu", icon: "handshake" as IconName },
  {
    href: "/notifications" as const,
    label: "Thông báo",
    icon: "bell" as IconName,
  },
  { href: "/account" as const, label: "Tài khoản", icon: "user" as IconName },
];

function WebThemePolish() {
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    if (!document.getElementById("lostlink-fonts")) {
      const link = document.createElement("link");
      link.id = "lostlink-fonts";
      link.rel = "stylesheet";
      link.href =
        "https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&display=swap";
      document.head.appendChild(link);
    }
    if (!document.getElementById("lostlink-surface-css")) {
      const style = document.createElement("style");
      style.id = "lostlink-surface-css";
      style.textContent = `
        body, input, textarea, button {
          font-family: "Be Vietnam Pro", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif !important;
          -webkit-font-smoothing: antialiased;
        }
        ::selection { background: #edf3fa; color: #0f1d30; }
        input:focus, textarea:focus { outline: none; }
        ::-webkit-scrollbar { width: 8px; height: 8px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: #cbd6e2; border-radius: 999px; }
        ::-webkit-scrollbar-thumb:hover { background: #a8b9cc; }
      `;
      document.head.appendChild(style);
    }
  }, []);
  return null;
}

function NavigationLink({
  item,
  mobile = false,
}: {
  item: (typeof links)[number];
  mobile?: boolean;
}) {
  const path = usePathname();
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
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
        accessibilityLabel={item.label}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={StyleSheet.flatten([
          nav.link,
          mobile && nav.mobileLink,
          selected && { backgroundColor: colors.greenSoft },
          !selected && hovered && { backgroundColor: colors.surface },
          pressed && { opacity: 0.72 },
        ])}
      >
        <Icon
          name={item.icon}
          size={mobile ? 20 : 17}
          color={selected ? colors.green : colors.muted}
        />
        <Text
          style={{
            fontSize: mobile ? 12 : 14,
            lineHeight: 20,
            fontWeight: selected ? "700" : "500",
            color: selected ? colors.green : colors.ink,
          }}
        >
          {item.label}
        </Text>
      </Pressable>
    </Link>
  );
}

function Header() {
  const { session } = useSession();
  const { width } = useWindowDimensions();
  const path = usePathname();
  const compact = width < breakpoints.desktop;
  const [addHovered, setAddHovered] = useState(false);
  const [addPressed, setAddPressed] = useState(false);
  const initial = session
    ? String(session.user.user_metadata.display_name || "B")
        .slice(0, 1)
        .toUpperCase()
    : "";

  return (
    <SafeAreaView edges={["top"]} style={nav.header}>
      <View
        style={[
          nav.headerInner,
          { paddingHorizontal: compact ? space.lg : space.xxl },
        ]}
      >
        <View
          style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}
        >
          {compact && path !== "/" && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Quay lại"
              style={({ pressed }) => [
                nav.back,
                pressed && {
                  backgroundColor: colors.surface,
                  borderRadius: radius.pill,
                },
              ]}
              onPress={() =>
                router.canGoBack() ? router.back() : router.replace("/")
              }
            >
              <Icon name="arrowLeft" />
            </Pressable>
          )}
          <Link href="/" asChild>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel="LostLink · Trang chủ"
              style={nav.brand}
            >
              <View style={nav.brandMark}>
                <Icon name="link" size={19} color={colors.card} />
              </View>
              <Text style={nav.brandText}>LostLink</Text>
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

        {session ? (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: space.sm,
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đăng tin"
              onPress={() => router.push("/report/new")}
              onHoverIn={() => setAddHovered(true)}
              onHoverOut={() => setAddHovered(false)}
              onPressIn={() => setAddPressed(true)}
              onPressOut={() => setAddPressed(false)}
              style={StyleSheet.flatten([
                nav.add,
                compact && nav.addCompact,
                (addHovered || addPressed) && {
                  backgroundColor: colors.green,
                },
              ])}
            >
              <Icon name="plus" size={16} color={colors.card} />
              <Text style={nav.addText}>Đăng tin</Text>
            </Pressable>
            <Link href="/account" asChild>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel="Mở tài khoản"
                style={nav.avatar}
              >
                <Text
                  style={{
                    color: colors.green,
                    fontWeight: "700",
                    fontSize: 14,
                  }}
                >
                  {initial}
                </Text>
              </Pressable>
            </Link>
          </View>
        ) : (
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
              <Text style={nav.addText}>Đăng nhập</Text>
              <Icon name="arrowRight" size={15} color={colors.card} />
            </Pressable>
          </Link>
        )}
      </View>
    </SafeAreaView>
  );
}

function Navigation() {
  const { session } = useSession();
  const { width } = useWindowDimensions();
  const path = usePathname();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <WebThemePolish />
      <Stack
        screenOptions={{
          header: () => <Header />,
          contentStyle: { backgroundColor: colors.bg },
        }}
      />
      {session && width < breakpoints.desktop && path !== "/auth" && (
        <SafeAreaView edges={["bottom"]} style={nav.bottom}>
          <View style={nav.bottomInner}>
            {links.map((item) => (
              <NavigationLink key={item.href} item={item} mobile />
            ))}
          </View>
        </SafeAreaView>
      )}
    </View>
  );
}

export default function Layout() {
  return (
    <SessionProvider>
      <Navigation />
    </SessionProvider>
  );
}

const nav = StyleSheet.create({
  header: {
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  headerInner: {
    width: "100%",
    maxWidth: 1328,
    alignSelf: "center",
    minHeight: 72,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
    paddingVertical: space.sm,
  },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 44,
  },
  brandMark: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: colors.green,
    alignItems: "center",
    justifyContent: "center",
  },
  brandText: {
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: -0.5,
    color: colors.ink,
  },
  desktopLinks: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  link: {
    minHeight: 42,
    paddingHorizontal: 14,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
    flexDirection: "row",
    gap: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  mobileLink: {
    flex: 1,
    flexDirection: "column",
    gap: space.xs,
    paddingHorizontal: space.xs,
    borderRadius: radius.control,
    minHeight: 56,
  },
  add: {
    minHeight: 42,
    backgroundColor: colors.ink,
    borderRadius: radius.pill,
    paddingHorizontal: 18,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  addCompact: {
    paddingHorizontal: 14,
    minHeight: 40,
  },
  addText: {
    fontSize: 13.5,
    fontWeight: "600",
    color: colors.card,
    lineHeight: 20,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.greenSoft,
  },
  back: {
    minHeight: 44,
    minWidth: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  bottom: {
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  bottomInner: {
    flexDirection: "row",
    padding: space.sm,
    gap: space.xs,
    maxWidth: 600,
    width: "100%",
    alignSelf: "center",
  },
});

