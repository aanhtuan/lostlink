import { useState, type ReactNode } from "react";
import { Pressable, Text, View, useWindowDimensions } from "react-native";
import { Icon, type IconName } from "./icons";
import { radius, space, useTheme } from "./theme";
import { Button, Card, StatusBadge, useI18n, useStyles } from "./ui";

const navigation = {
  overview: { label: "Tổng quan", icon: "monitor" },
  queue: { label: "Việc cần xử lý", icon: "alertTriangle" },
  posts: { label: "Tin đăng", icon: "documents" },
  sanctions: { label: "Chế tài và khiếu nại", icon: "shield" },
  accounts: { label: "Tài khoản", icon: "user" },
  audit: { label: "Nhật ký", icon: "clock" },
} satisfies Record<string, { label: string; icon: IconName }>;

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

  return (
    <View
      style={{
        flexDirection: desktop ? "row" : "column",
        alignItems: desktop ? "flex-start" : "stretch",
        gap: space.xl,
        minWidth: 0,
      }}
    >
      <Card
        style={{
          width: desktop ? 204 : undefined,
          padding: space.sm,
          gap: space.md,
        }}
      >
        <View
          style={{
            padding: space.sm,
            gap: space.sm,
            flexDirection: compact ? "row" : "column",
            alignItems: compact ? "center" : "flex-start",
            flexWrap: "wrap",
            justifyContent: "space-between",
          }}
        >
          <Text accessibilityRole="header" aria-level={1} style={styles.h2}>
            {tr("Quản trị LostLink", "LostLink Admin")}
          </Text>
          <StatusBadge
            label="Quản trị viên"
            tone="neutral"
            uppercase={false}
            dot
          />
        </View>
        {compact && (
          <DashboardButton
            label={menuOpen ? "Thu gọn mục quản trị" : "Mở mục quản trị"}
            currentSection={navigation[section].label}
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
                gap: space.xs,
              }}
            >
              {(Object.keys(navigation) as AdminSection[]).map((key) => (
                <DashboardButton
                  key={key}
                  active={key === section}
                  icon={navigation[key].icon}
                  label={navigation[key].label}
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
                title="Làm mới dữ liệu"
                icon="refresh"
                secondary
                onPress={refresh}
              />
            </View>
          </>
        )}
      </Card>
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
  const { colors } = useTheme();
  const styles = useStyles();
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
        gap: space.sm,
        width: expand ? "100%" : undefined,
        maxWidth: "100%",
        minHeight: 44,
        paddingHorizontal: space.sm,
        paddingVertical: space.sm,
        borderWidth: 1,
        borderRadius: radius.control,
        borderColor: focus
          ? colors.focus
          : active
            ? colors.inputLine
            : "transparent",
        backgroundColor: active
          ? colors.greenSoft
          : hover || pressed
            ? colors.surface
            : "transparent",
      })}
    >
      <Icon name={icon} size={16} color={active ? colors.ink : colors.muted} />
      <View style={{ flexShrink: 1, minWidth: 0, gap: 2 }}>
        <Text
          style={[
            styles.text,
            { fontSize: 13, fontWeight: active ? "700" : "500" },
          ]}
        >
          {label}
        </Text>
        {currentSection && !expanded && (
          <Text style={styles.muted}>Đang xem: {currentSection}</Text>
        )}
      </View>
      {active && expand && (
        <View style={{ marginLeft: "auto" }}>
          <Icon name="chevronRight" size={14} color={colors.ink} />
        </View>
      )}
    </Pressable>
  );
}
