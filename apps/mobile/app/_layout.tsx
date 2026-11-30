import { useState } from "react";
import { Stack, Link, router, usePathname } from "expo-router";
import {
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
function NavigationLink({
  item,
  mobile = false,
}: {
  item: (typeof links)[number];
  mobile?: boolean;
}) {
  const path = usePathname();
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
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={StyleSheet.flatten([
          nav.link,
          mobile && nav.mobileLink,
          selected && { backgroundColor: colors.greenSoft },
          pressed && { opacity: 0.65 },
        ])}
      >
        <Icon
          name={item.icon}
          size={20}
          color={selected ? colors.green : colors.muted}
        />
        <Text
          style={{
            fontSize: mobile ? 12 : 14,
            lineHeight: 20,
            fontWeight: selected ? "700" : "500",
            color: selected ? colors.green : colors.muted,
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
  const [addPressed, setAddPressed] = useState(false);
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
                  backgroundColor: colors.greenSoft,
                  borderRadius: radius.control,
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
                <Icon name="link" size={23} color={colors.card} />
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
          !compact ? (
            <Link href="/report/new" asChild>
              <Pressable
                accessibilityRole="link"
                onPressIn={() => setAddPressed(true)}
                onPressOut={() => setAddPressed(false)}
                style={StyleSheet.flatten([
                  nav.add,
                  addPressed && { backgroundColor: colors.greenHover },
                ])}
              >
                <Icon name="plus" size={18} color={colors.card} />
                <Text style={nav.addText}>Đăng tin</Text>
              </Pressable>
            </Link>
          ) : (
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
                    fontSize: 16,
                  }}
                >
                  {String(session.user.user_metadata.display_name || "B")
                    .slice(0, 1)
                    .toUpperCase()}
                </Text>
              </Pressable>
            </Link>
          )
        ) : (
          <Link href="/auth" asChild>
            <Pressable accessibilityRole="link" style={nav.add}>
              <Text style={nav.addText}>Đăng nhập</Text>
              <Icon name="arrowRight" size={16} color={colors.card} />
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
    maxWidth: 1184,
    alignSelf: "center",
    minHeight: 80,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
    paddingVertical: space.md,
  },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    minHeight: 48,
  },
  brandMark: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.green,
    alignItems: "center",
    justifyContent: "center",
  },
  brandText: {
    fontSize: 23,
    fontWeight: "800",
    letterSpacing: -0.6,
    color: colors.ink,
  },
  desktopLinks: { flexDirection: "row", gap: space.xs },
  link: {
    minHeight: 48,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.control,
    flexDirection: "row",
    gap: space.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  mobileLink: {
    flex: 1,
    flexDirection: "column",
    gap: space.xs,
    paddingHorizontal: space.xs,
    borderRadius: radius.control,
    minHeight: 60,
  },
  add: {
    minHeight: 48,
    backgroundColor: colors.green,
    borderRadius: radius.control,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
  },
  addText: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.card,
    lineHeight: 22,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.greenSoft,
  },
  back: {
    minHeight: 48,
    minWidth: 48,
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
    gap: space.sm,
    maxWidth: 600,
    width: "100%",
    alignSelf: "center",
  },
});
