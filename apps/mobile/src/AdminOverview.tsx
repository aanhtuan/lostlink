import { useEffect, useState, type ReactNode } from "react";
import { Pressable, Text, View, useWindowDimensions } from "react-native";
import {
  CaseActivityChart,
  PendingBreakdown,
  PostActivityChart,
} from "./AdminCaseCharts";
import { Icon, type IconName } from "./icons";
import { font, radius, space, useTheme } from "./theme";
import { Card, Chips, useI18n, useStyles } from "./ui";

const periods = { "7": "7 ngày", "14": "14 ngày", "30": "30 ngày" };

const metrics = [
  {
    key: "disputes",
    label: "Tranh chấp bàn giao",
    icon: "handshake",
    detail: "Đối chiếu lịch hẹn và giải trình",
  },
  {
    key: "complaints",
    label: "Tin bị báo cáo",
    icon: "documents",
    detail: "Xem xét giữ nguyên hoặc ẩn tin",
  },
  {
    key: "appeals",
    label: "Khiếu nại",
    icon: "shield",
    detail: "Xét lại chế tài đã ban hành",
  },
] as const;
export type OverviewMetric = (typeof metrics)[number]["key"];

type PendingCase = {
  id: string;
  claim_id: string | null;
  created_at: string;
  report: { title: string } | null;
};
type Activity = {
  id: number;
  title: string;
  actor: string;
  created_at: string;
};
type Snapshot<T> = {
  version: number;
  checkedAt: number;
  counts: (number | null)[];
  cases: T[] | null;
  activity: Activity[] | null;
};

function waitTime(createdAt: string, checkedAt: number) {
  const minutes = Math.max(
    0,
    Math.floor((checkedAt - Date.parse(createdAt)) / 60000),
  );
  if (minutes < 1) return "Vừa tiếp nhận";
  if (minutes < 60) return `Chờ ${minutes} phút`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `Chờ ${hours} giờ` : `Chờ ${Math.floor(hours / 24)} ngày`;
}

export function AdminOverview<T extends PendingCase>({
  version,
  loadCounts,
  loadCases,
  loadActivity,
  onOpenCase,
  onOpenAudit,
  onOpenQueue,
}: {
  version: number;
  loadCounts: (metric: OverviewMetric) => Promise<number>;
  loadCases: () => Promise<T[]>;
  loadActivity: () => Promise<Activity[]>;
  onOpenCase: (row: T) => void;
  onOpenAudit: () => void;
  onOpenQueue: (metric?: OverviewMetric) => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { dateLocale } = useI18n();
  const { width } = useWindowDimensions();
  const sideBySide = width >= 1120;
  const compact = width < 610;
  const [days, setDays] = useState("7");
  const [result, setResult] = useState<Snapshot<T>>();
  useEffect(() => {
    let active = true;
    const value = <V,>(entry: PromiseSettledResult<V>) =>
      entry.status === "fulfilled" ? entry.value : null;
    void Promise.allSettled([
      Promise.allSettled(metrics.map(({ key }) => loadCounts(key))),
      loadCases(),
      loadActivity(),
    ]).then(([counts, cases, activity]) => {
      if (active)
        setResult({
          version,
          checkedAt: Date.now(),
          counts: value(counts)?.map(value) ?? metrics.map(() => null),
          cases: value(cases),
          activity: value(activity),
        });
    });
    return () => {
      active = false;
    };
  }, [version, loadCounts, loadCases, loadActivity]);

  const snapshot = result?.version === version ? result : undefined;
  const counts = snapshot?.counts;
  const total = counts?.every((n): n is number => n !== null)
    ? counts.reduce((sum, n) => sum + n, 0)
    : undefined;
  const date = (timestamp: string) =>
    new Date(timestamp).toLocaleString(dateLocale, {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  return (
    <>
      <View style={{ gap: space.xs }}>
        <Text style={[styles.label, { color: colors.emerald }]}>
          ĐIỀU HÀNH · LOSTLINK
        </Text>
        <Text accessibilityRole="header" aria-level={2} style={styles.title}>
          Tổng quan vận hành
        </Text>
        <Text style={styles.muted}>
          Theo dõi hồ sơ và mở ngay những việc cần xử lý.
        </Text>
      </View>

      <View
        style={{ flexDirection: compact ? "column" : "row", gap: space.md }}
      >
        {metrics.map(({ key, label, icon, detail }, index) => {
          const count = counts?.[index];
          const quantity = (
            <Text
              nativeID={`admin-metric-${key}`}
              style={{
                fontFamily: font.mono,
                color: colors.ink,
                fontSize: compact ? 20 : 28,
                lineHeight: compact ? 26 : 34,
              }}
              accessibilityLabel={
                count === null
                  ? "Không tải được số lượng"
                  : count === undefined
                    ? "Đang tải số lượng"
                    : `${count} việc đang chờ`
              }
            >
              {count?.toLocaleString(dateLocale) ?? "—"}
            </Text>
          );
          return (
            <Card
              key={key}
              style={{
                flex: compact ? undefined : 1,
                minWidth: 0,
                padding: 0,
                gap: 0,
                overflow: "hidden",
              }}
            >
              <OverviewLink
                label={`Xem ${label.toLocaleLowerCase("vi-VN")}`}
                onPress={() => onOpenQueue(key)}
                descriptionId={`admin-metric-${key}`}
              >
                <Glyph icon={icon} pending={count != null && count > 0} />
                <View style={{ flex: 1, minWidth: 0, gap: space.xs }}>
                  <Text style={styles.label}>{label}</Text>
                  {!compact && quantity}
                  {!compact && <Text style={styles.muted}>{detail}</Text>}
                </View>
                {compact && quantity}
              </OverviewLink>
            </Card>
          );
        })}
      </View>

      <View style={{ gap: space.xs }}>
        <Text style={styles.label}>Kỳ thống kê</Text>
        <Text style={styles.muted}>
          Áp dụng cho hai biểu đồ theo ngày · Giờ Việt Nam
        </Text>
        <Chips value={days} options={periods} onChange={setDays} />
      </View>

      <View
        style={{ flexDirection: sideBySide ? "row" : "column", gap: space.lg }}
      >
        <CaseActivityChart
          days={days}
          version={version}
          flex={sideBySide ? 1.9 : undefined}
        />
        <PendingBreakdown
          counts={counts}
          labels={metrics.map(({ label }) => label)}
          total={total}
          flex={sideBySide ? 1 : undefined}
        />
      </View>

      <PostActivityChart days={days} version={version} />

      <View
        style={{
          flexDirection: sideBySide ? "row" : "column",
          gap: space.lg,
          alignItems: sideBySide ? "flex-start" : "stretch",
        }}
      >
        <OverviewPanel
          title="Hồ sơ chờ lâu nhất"
          description="Tối đa 4 tranh chấp hoặc tin bị báo cáo, xếp từ cũ đến mới."
          link="Mở hàng đợi hồ sơ"
          onOpen={() => onOpenQueue()}
          flex={sideBySide ? 1.2 : undefined}
        >
          {!snapshot ? (
            <Message live>Đang tải hồ sơ…</Message>
          ) : snapshot.cases === null ? (
            <Message live>Không tải được hồ sơ. Hãy làm mới dữ liệu.</Message>
          ) : snapshot.cases.length === 0 ? (
            <Message>Không có tranh chấp hoặc tin bị báo cáo đang chờ.</Message>
          ) : (
            snapshot.cases.map((row) => {
              const kind =
                row.claim_id === null
                  ? "Tin bị báo cáo"
                  : "Tranh chấp bàn giao";
              const reference = row.id.slice(0, 8).toUpperCase();
              const title =
                row.report?.title ??
                (row.claim_id === null ? "Tin đăng" : "Hồ sơ bàn giao");
              return (
                <OverviewLink
                  key={row.id}
                  label={`Mở hồ sơ: ${title}, ${kind}, mã ${reference}`}
                  onPress={() => onOpenCase(row)}
                  divider
                >
                  <Glyph
                    icon={row.claim_id === null ? "documents" : "handshake"}
                    pending
                  />
                  <View style={{ flex: 1, minWidth: 0, gap: space.xs }}>
                    <Text style={styles.label}>{title}</Text>
                    <Text style={styles.muted}>
                      {kind} · #{reference}
                    </Text>
                    <Text style={styles.muted}>
                      {waitTime(row.created_at, snapshot.checkedAt)} ·{" "}
                      {date(row.created_at)}
                    </Text>
                  </View>
                </OverviewLink>
              );
            })
          )}
        </OverviewPanel>

        <OverviewPanel
          title="Hoạt động gần đây"
          description="Các thao tác được ghi trong nhật ký quản trị"
          link="Mở nhật ký quản trị"
          onOpen={onOpenAudit}
          flex={sideBySide ? 1 : undefined}
        >
          {!snapshot ? (
            <Message live>Đang tải hoạt động…</Message>
          ) : snapshot.activity === null ? (
            <Message live>
              Không tải được hoạt động. Hãy làm mới dữ liệu.
            </Message>
          ) : snapshot.activity.length === 0 ? (
            <Message>Chưa có thao tác được ghi lại.</Message>
          ) : (
            snapshot.activity.map((entry) => (
              <View
                key={entry.id}
                style={{
                  flexDirection: "row",
                  alignItems: "flex-start",
                  gap: space.md,
                  padding: space.lg,
                  borderTopWidth: 1,
                  borderColor: colors.line,
                }}
              >
                <Glyph icon="clock" />
                <View style={{ flex: 1, minWidth: 0, gap: space.xs }}>
                  <Text style={styles.label}>{entry.title}</Text>
                  <Text style={styles.muted}>
                    {entry.actor} · {date(entry.created_at)}
                  </Text>
                </View>
              </View>
            ))
          )}
        </OverviewPanel>
      </View>
    </>
  );
}

function OverviewPanel({
  title,
  description,
  link,
  onOpen,
  flex,
  children,
}: {
  title: string;
  description: string;
  link: string;
  onOpen: () => void;
  flex?: number;
  children: ReactNode;
}) {
  const styles = useStyles();
  return (
    <Card style={{ flex, minWidth: 0, padding: 0, gap: 0, overflow: "hidden" }}>
      <View style={{ padding: space.lg, gap: space.xs }}>
        <Text accessibilityRole="header" aria-level={3} style={styles.h2}>
          {title}
        </Text>
        <Text style={styles.muted}>{description}</Text>
      </View>
      {children}
      <OverviewLink label={link} onPress={onOpen} divider>
        <Text style={[styles.label, { flex: 1 }]}>{link}</Text>
      </OverviewLink>
    </Card>
  );
}

function Message({ children, live }: { children: string; live?: boolean }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <Text
      accessibilityRole={live ? "status" : undefined}
      style={[
        styles.muted,
        { borderTopWidth: 1, borderColor: colors.line, padding: space.lg },
      ]}
    >
      {children}
    </Text>
  );
}

function Glyph({ icon, pending }: { icon: IconName; pending?: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: 32,
        height: 32,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radius.sm,
        backgroundColor: pending ? colors.amberSoft : colors.surface,
      }}
    >
      <Icon
        name={icon}
        size={16}
        color={pending ? colors.amber : colors.muted}
      />
    </View>
  );
}

function OverviewLink({
  label,
  onPress,
  divider,
  descriptionId,
  children,
}: {
  label: string;
  onPress: () => void;
  divider?: boolean;
  descriptionId?: string;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  return (
    <View style={{ borderTopWidth: divider ? 1 : 0, borderColor: colors.line }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        aria-describedby={descriptionId}
        onPress={onPress}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        style={({ pressed }) => ({
          borderWidth: 2,
          borderColor: focused ? colors.focus : "transparent",
          minHeight: 48,
          flexDirection: "row",
          alignItems: "center",
          gap: space.md,
          paddingHorizontal: 14,
          paddingVertical: space.sm,
          backgroundColor: pressed
            ? colors.surfaceHover
            : hovered
              ? colors.surface
              : colors.card,
        })}
      >
        {children}
        <Icon name="chevronRight" size={15} color={colors.muted} />
      </Pressable>
    </View>
  );
}
