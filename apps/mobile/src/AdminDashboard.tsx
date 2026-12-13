import { useEffect, useState, type ReactNode } from "react";
import { Pressable, Text, View, useWindowDimensions } from "react-native";
import { supabase } from "./client";
import { Icon, type IconName } from "./icons";
import { font, radius, space, useTheme } from "./theme";
import { Button, Card, StatusBadge, useStyles } from "./ui";

const navigation = {
  queue: { label: "Việc cần xử lý", icon: "alertTriangle" },
  posts: { label: "Tin đăng", icon: "documents" },
  sanctions: { label: "Chế tài và khiếu nại", icon: "shield" },
  accounts: { label: "Tài khoản", icon: "user" },
  audit: { label: "Nhật ký", icon: "clock" },
} satisfies Record<string, { label: string; icon: IconName }>;

export type AdminSection = keyof typeof navigation;
export type QueueKind = "disputes" | "complaints";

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
  const { width } = useWindowDimensions();
  const desktop = width >= 970;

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
          width: desktop ? 224 : undefined,
          padding: space.md,
          gap: space.md,
        }}
      >
        <View
          style={{
            paddingHorizontal: space.sm,
            paddingTop: space.sm,
            gap: space.sm,
          }}
        >
          <StatusBadge
            label="Quản trị viên"
            tone="neutral"
            uppercase={false}
            dot
          />
          <Text style={styles.label}>Điều hành LostLink</Text>
        </View>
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
              onPress={() => onSelect(key)}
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
            title="Làm mới bảng quản trị"
            icon="refresh"
            secondary
            onPress={refresh}
          />
        </View>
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
}: {
  active: boolean;
  icon: IconName;
  label: string;
  onPress: () => void;
  expand: boolean;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [focus, setFocus] = useState(false);
  const [hover, setHover] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      aria-pressed={active}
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
      <Text
        style={[
          styles.text,
          { fontSize: 13, fontWeight: active ? "700" : "500", flexShrink: 1 },
        ]}
      >
        {label}
      </Text>
      {active && expand && (
        <View style={{ marginLeft: "auto" }}>
          <Icon name="chevronRight" size={14} color={colors.ink} />
        </View>
      )}
    </Pressable>
  );
}

const metrics = [
  {
    key: "complaints",
    label: "Tin bị báo cáo",
    detail: "Chờ kiểm duyệt",
    icon: "documents",
  },
  {
    key: "disputes",
    label: "Tranh chấp bàn giao",
    detail: "Chờ xét hồ sơ",
    icon: "handshake",
  },
  {
    key: "appeals",
    label: "Khiếu nại",
    detail: "Chờ xem lại chế tài",
    icon: "shield",
  },
] as const;
type Metric = (typeof metrics)[number]["key"];

export function AdminMetrics({
  version,
  onSelect,
}: {
  version: number;
  onSelect: (metric: Metric) => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [snapshot, setSnapshot] = useState<{
    version: number;
    values: Record<Metric, number | null>;
  }>();
  useEffect(() => {
    let active = true;
    const pending = () =>
      supabase
        .from("abuse_reports")
        .select("id", { count: "exact", head: true })
        .eq("resolved", false);
    void Promise.allSettled([
      pending().is("claim_id", null),
      pending().not("claim_id", "is", null),
      supabase
        .from("account_sanctions")
        .select("id", { count: "exact", head: true })
        .eq("appeal_status", "pending"),
    ]).then(([complaints, disputes, appeals]) => {
      const count = (result: typeof complaints) =>
        result.status === "fulfilled" && !result.value.error
          ? result.value.count
          : null;
      if (active)
        setSnapshot({
          version,
          values: {
            complaints: count(complaints),
            disputes: count(disputes),
            appeals: count(appeals),
          },
        });
    });
    return () => {
      active = false;
    };
  }, [version]);

  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.md }}>
      {metrics.map(({ key, label, icon, detail }) => {
        const count =
          snapshot?.version === version ? snapshot.values[key] : undefined;
        return (
          <Card
            key={key}
            style={{
              flexGrow: 1,
              flexBasis: 174,
              padding: space.lg,
              gap: space.md,
            }}
          >
            <View
              style={{
                width: 34,
                height: 34,
                justifyContent: "center",
                alignItems: "center",
                borderRadius: radius.sm,
                backgroundColor:
                  count && count > 0 ? colors.amberSoft : colors.surface,
              }}
            >
              <Icon
                name={icon}
                size={17}
                color={count && count > 0 ? colors.amber : colors.muted}
              />
            </View>
            <View style={{ gap: space.xs }}>
              <Text style={styles.label}>{label}</Text>
              <Text
                accessibilityLabel={
                  count == null
                    ? count === null
                      ? "Không tải được số lượng"
                      : "Đang tải số lượng"
                    : String(count)
                }
                style={{
                  color: colors.ink,
                  fontFamily: font.serif,
                  fontSize: 34,
                  lineHeight: 42,
                }}
              >
                {count ?? "—"}
              </Text>
              <Text style={styles.muted}>{detail}</Text>
            </View>
            <Button
              title={`Xem ${label.toLocaleLowerCase("vi-VN")}`}
              icon="arrowUpRight"
              secondary
              onPress={() => onSelect(key)}
            />
          </Card>
        );
      })}
    </View>
  );
}
