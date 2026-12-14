import { useState, type ReactNode } from "react";
import { Platform, Pressable, Text, View, useWindowDimensions } from "react-native";
import { Icon, type IconName } from "./icons";
import { FadeInView } from "./motion";
import { radius, space, useTheme } from "./theme";
import { Button, Card, StatusBadge, useI18n, useStyles } from "./ui";

const navigation = {
  overview: { vi: "Tổng quan", en: "Overview", icon: "monitor" },
  queue: { vi: "Việc cần xử lý", en: "Action Queue", icon: "alertTriangle" },
  posts: { vi: "Tin đăng", en: "Reports", icon: "documents" },
  sanctions: { vi: "Chế tài & khiếu nại", en: "Sanctions & Appeals", icon: "shield" },
  accounts: { vi: "Tài khoản", en: "Accounts", icon: "user" },
  audit: { vi: "Nhật ký", en: "Audit Log", icon: "clock" },
} satisfies Record<string, { vi: string; en: string; icon: IconName }>;

export type AdminSection = keyof typeof navigation;
export type QueueKind = "all" | "disputes" | "complaints";

export function AdminDashboard({
  section,
  onSelect,
  refresh,
  children,
}: {
  section: AdminSection;
  onSelect: (section: AdminSection) => void;
  refresh: () => void;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { tr } = useI18n();
  const { width } = useWindowDimensions();
  const desktop = width >= 970;
  const compact = width < 610;
  const [menuOpen, setMenuOpen] = useState(false);

  const sectionLabel = (key: AdminSection) =>
    tr(navigation[key].vi, navigation[key].en);

  return (
    <View
      style={{
        flexDirection: desktop ? "row" : "column",
        alignItems: desktop ? "flex-start" : "stretch",
        gap: space.xl,
        minWidth: 0,
      }}
    >
      <FadeInView duration={340} distance={8}>
        <Card
          style={{
            width: desktop ? 240 : undefined,
            padding: 10,
            gap: space.md,
          }}
        >
          <View
            style={{
              paddingHorizontal: 8,
              paddingTop: 6,
              paddingBottom: 8,
              gap: 8,
              flexDirection: compact ? "row" : "column",
              alignItems: compact ? "center" : "flex-start",
              flexWrap: "wrap",
              justifyContent: "space-between",
              borderBottomWidth: 1,
              borderBottomColor: colors.line,
            }}
          >
            <View style={{ gap: 4 }}>
              <Text
                accessibilityRole="header"
                aria-level={1}
                style={[styles.h2, { fontSize: 16.5 }]}
              >
                {tr("Quản trị LostLink", "LostLink Admin")}
              </Text>
              {!compact && (
                <StatusBadge
                  label={tr("Quản trị viên", "Administrator")}
                  tone="emerald"
                  dot
                  pulse
                />
              )}
            </View>
            {compact && (
              <StatusBadge
                label={tr("Quản trị viên", "Admin")}
                tone="emerald"
                dot
              />
            )}
          </View>

          {compact && (
            <DashboardButton
              label={
                menuOpen
                  ? tr("Thu gọn mục quản trị", "Collapse navigation")
                  : tr("Mở mục quản trị", "Open navigation")
              }
              currentSection={sectionLabel(section)}
              icon="filters"
              active={false}
              expanded={menuOpen}
              expand
              onPress={() => setMenuOpen((open) => !open)}
            />
          )}

          {(!compact || menuOpen) && (
            <>
              <View
                style={{
                  flexDirection: desktop ? "column" : "row",
                  flexWrap: "wrap",
                  gap: 4,
                }}
              >
                {(Object.keys(navigation) as AdminSection[]).map((key) => (
                  <DashboardButton
                    key={key}
                    active={key === section}
                    icon={navigation[key].icon}
                    label={sectionLabel(key)}
                    onPress={() => {
                      onSelect(key);
                      setMenuOpen(false);
                    }}
                    expand={desktop}
                  />
                ))}
              </View>
              <View
                style={{
                  borderTopWidth: 1,
                  borderColor: colors.line,
                  paddingTop: space.md,
                }}
              >
                <Button
                  title={tr("Làm mới dữ liệu", "Refresh data")}
                  icon="refresh"
                  secondary
                  fullWidth={desktop}
                  onPress={refresh}
                />
              </View>
            </>
          )}
        </Card>
      </FadeInView>

      <View
        style={{
          flex: desktop ? 1 : undefined,
          minWidth: 0,
          width: desktop ? undefined : "100%",
          gap: space.lg,
        }}
      >
        {children}
      </View>
    </View>
  );
}

function DashboardButton({
  active,
  icon,
  label,
  onPress,
  expand,
  expanded,
  currentSection,
}: {
  active: boolean;
  icon: IconName;
  label: string;
  onPress: () => void;
  expand: boolean;
  expanded?: boolean;
  currentSection?: string;
}) {
  const { colors, isDark } = useTheme();
  const styles = useStyles();
  const { tr } = useI18n();
  const [focus, setFocus] = useState(false);
  const [hover, setHover] = useState(false);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-pressed={expanded === undefined ? active : undefined}
      aria-expanded={expanded}
      onPress={onPress}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        width: expand ? "100%" : undefined,
        maxWidth: "100%",
        minHeight: 40,
        paddingHorizontal: 8,
        paddingVertical: 7,
        borderWidth: 1,
        borderRadius: radius.sm,
        borderColor: focus
          ? colors.focus
          : active
            ? colors.inputLine
            : hover
              ? colors.line
              : "transparent",
        backgroundColor: active
          ? isDark
            ? "#1c1c20"
            : colors.surfaceHover
          : pressed
            ? colors.surfaceHover
            : hover
              ? colors.surface
              : "transparent",
      })}
    >
      <View
        style={{
          width: 26,
          height: 26,
          borderRadius: radius.xs,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: active ? colors.green : colors.surface,
          borderWidth: 1,
          borderColor: active ? colors.green : colors.line,
        }}
      >
        <Icon
          name={icon}
          size={13}
          color={active ? colors.onPrimary : hover ? colors.ink : colors.muted}
        />
      </View>
      <View style={{ flexShrink: 1, minWidth: 0, gap: 2 }}>
        <Text
          numberOfLines={1}
          style={[
            styles.text,
            {
              fontSize: 13,
              lineHeight: 18,
              fontWeight: active ? "600" : "500",
              color: active || hover ? colors.ink : colors.muted,
            },
          ]}
        >
          {label}
        </Text>
        {currentSection && !expanded && (
          <Text style={[styles.muted, { fontSize: 11.5 }]}>
            {tr("Đang xem:", "Viewing:")} {currentSection}
          </Text>
        )}
      </View>
      {expand && (active || hover) && (
        <View
          style={{
            marginLeft: "auto",
            transform:
              hover && !active && Platform.OS === "web"
                ? [{ translateX: 2 }]
                : undefined,
          }}
        >
          <Icon
            name="chevronRight"
            size={13}
            color={active ? colors.ink : colors.muted}
          />
        </View>
      )}
    </Pressable>
  );
}
