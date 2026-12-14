import { useEffect, useState, type ReactNode } from "react";
import {
  Platform,
  Pressable,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import {
  CaseActivityChart,
  PendingBreakdown,
  PostActivityChart,
} from "./AdminCaseCharts";
import { Icon, type IconName } from "./icons";
import { CountUpNumber, FadeInView, SkeletonBox } from "./motion";
import { font, radius, space, useTheme } from "./theme";
import { Card, StatusBadge, useI18n, useStyles } from "./ui";

const periodKeys = ["7", "14", "30"] as const;

const metrics = [
  {
    key: "disputes",
    vi: "Tranh chấp bàn giao",
    en: "Handover disputes",
    icon: "handshake",
    detailVi: "Đối chiếu lịch hẹn và giải trình",
    detailEn: "Review appointments & statements",
    tone: "amber" as const,
  },
  {
    key: "complaints",
    vi: "Tin bị báo cáo",
    en: "Reported posts",
    icon: "documents",
    detailVi: "Xem xét giữ nguyên hoặc ẩn tin",
    detailEn: "Keep visible or hide reported items",
    tone: "emerald" as const,
  },
  {
    key: "appeals",
    vi: "Khiếu nại",
    en: "Appeals",
    icon: "shield",
    detailVi: "Xét lại chế tài đã ban hành",
    detailEn: "Review active sanction appeals",
    tone: "red" as const,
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

function waitTime(createdAt: string, checkedAt: number, isEn: boolean) {
  const minutes = Math.max(
    0,
    Math.floor((checkedAt - Date.parse(createdAt)) / 60000),
  );
  if (minutes < 1) return isEn ? "Just received" : "Vừa tiếp nhận";
  if (minutes < 60) return isEn ? `Waiting ${minutes}m` : `Chờ ${minutes} phút`;
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? isEn
      ? `Waiting ${hours}h`
      : `Chờ ${hours} giờ`
    : isEn
      ? `Waiting ${Math.floor(hours / 24)}d`
      : `Chờ ${Math.floor(hours / 24)} ngày`;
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
  const { colors, isDark } = useTheme();
  const { tr, isEn, dateLocale } = useI18n();
  const { width } = useWindowDimensions();
  const sideBySide = width >= 1120;
  const compact = width < 610;
  const [days, setDays] = useState("7");
  const [hoveredPeriod, setHoveredPeriod] = useState<string | null>(null);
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
      {/* Editorial Header + Inline Period Switcher */}
      <FadeInView
        duration={360}
        distance={8}
        style={{
          flexDirection: sideBySide ? "row" : "column",
          alignItems: sideBySide ? "flex-end" : "flex-start",
          justifyContent: "space-between",
          gap: space.md,
        }}
      >
        <View style={{ gap: 6, flex: 1, minWidth: 0 }}>
          <StatusBadge
            label={tr("Điều hành hệ thống", "Operations Console")}
            tone="emerald"
            dot
            pulse
          />
          <Text
            accessibilityRole="header"
            aria-level={2}
            style={[styles.title, compact && { fontSize: 26, lineHeight: 32 }]}
          >
            {tr("Tổng quan vận hành", "Operations Overview")}
          </Text>
          <Text style={styles.muted}>
            {tr(
              "Theo dõi lưu lượng hồ sơ, biểu đồ hoạt động và xử lý nhanh các mục đang chờ.",
              "Monitor case flow, daily activity charts, and open pending items directly.",
            )}
          </Text>
        </View>

        <View style={{ gap: 5, alignItems: sideBySide ? "flex-end" : "flex-start" }}>
          <Text
            style={{
              fontSize: 11,
              fontWeight: "600",
              letterSpacing: 0.7,
              color: colors.muted,
              textTransform: "uppercase",
            }}
          >
            {tr("Kỳ thống kê · Giờ VN", "Range · VN Time")}
          </Text>
          <View
            style={{
              flexDirection: "row",
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.line,
              borderRadius: radius.sm,
              padding: 3,
              gap: 3,
            }}
          >
            {periodKeys.map((k) => {
              const active = days === k;
              const hovered = hoveredPeriod === k;
              const label = isEn ? `${k}d` : `${k} ngày`;
              return (
                <Pressable
                  key={k}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={label}
                  onPress={() => setDays(k)}
                  onHoverIn={() => setHoveredPeriod(k)}
                  onHoverOut={() => setHoveredPeriod(null)}
                  style={{
                    height: 30,
                    paddingHorizontal: 11,
                    borderRadius: radius.xs,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: active
                      ? colors.green
                      : hovered
                        ? colors.surface
                        : "transparent",
                  }}
                >
                  <Text
                    style={{
                      fontFamily: font.mono,
                      fontSize: 12,
                      fontWeight: active ? "700" : "500",
                      color: active
                        ? colors.onPrimary
                        : hovered
                          ? colors.ink
                          : colors.muted,
                    }}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </FadeInView>

      {/* 3 Bento KPI Metric Cards */}
      <View
        style={{ flexDirection: compact ? "column" : "row", gap: space.md }}
      >
        {metrics.map(({ key, vi, en, icon, detailVi, detailEn, tone }, index) => {
          const count = counts?.[index];
          const label = tr(vi, en);
          const detail = tr(detailVi, detailEn);
          const hasPending = count != null && count > 0;
          const accentColor =
            tone === "amber"
              ? colors.amber
              : tone === "red"
                ? colors.red
                : colors.emerald;

          const quantity =
            count === undefined ? (
              <SkeletonBox
                style={{ width: 42, height: compact ? 22 : 30, borderRadius: 5 }}
              />
            ) : count === null ? (
              <Text
                nativeID={`admin-metric-${key}`}
                accessibilityLabel={tr(
                  "Không tải được số lượng",
                  "Failed to load count",
                )}
                style={{
                  fontFamily: font.mono,
                  color: colors.muted,
                  fontSize: compact ? 20 : 28,
                  lineHeight: compact ? 26 : 34,
                }}
              >
                —
              </Text>
            ) : (
              <View
                nativeID={`admin-metric-${key}`}
                accessibilityLabel={`${count} ${tr("việc đang chờ", "pending items")}`}
              >
                <CountUpNumber
                  value={count}
                  style={{
                    fontFamily: font.mono,
                    color: hasPending ? accentColor : colors.ink,
                    fontSize: compact ? 20 : 28,
                    lineHeight: compact ? 26 : 34,
                    fontWeight: "600",
                  }}
                />
              </View>
            );

          return (
            <FadeInView
              key={key}
              delay={index * 55}
              duration={380}
              distance={10}
              style={{ flex: compact ? undefined : 1, minWidth: 0 }}
            >
              <MetricBentoCard
                label={label}
                detail={detail}
                icon={icon}
                pending={hasPending}
                tone={tone}
                compact={compact}
                quantity={quantity}
                descriptionId={`admin-metric-${key}`}
                isDark={isDark}
                onPress={() => onOpenQueue(key)}
              />
            </FadeInView>
          );
        })}
      </View>

      {/* Activity Charts Row */}
      <View
        style={{ flexDirection: sideBySide ? "row" : "column", gap: space.lg }}
      >
        <CaseActivityChart
          days={days}
          version={version}
          flex={sideBySide ? 1.85 : undefined}
        />
        <PendingBreakdown
          counts={counts}
          labels={metrics.map(({ vi, en }) => tr(vi, en))}
          total={total}
          flex={sideBySide ? 1 : undefined}
        />
      </View>

      <PostActivityChart days={days} version={version} />

      {/* Bottom 2-Column Panels: Longest Waiting + Recent Activity */}
      <View
        style={{
          flexDirection: sideBySide ? "row" : "column",
          gap: space.lg,
          alignItems: sideBySide ? "flex-start" : "stretch",
        }}
      >
        <OverviewPanel
          title={tr("Hồ sơ chờ lâu nhất", "Longest-waiting cases")}
          description={tr(
            "Tối đa 4 tranh chấp hoặc tin bị báo cáo, xếp từ cũ đến mới.",
            "Up to 4 oldest pending disputes or reported posts.",
          )}
          link={tr("Mở hàng đợi hồ sơ", "Open action queue")}
          onOpen={() => onOpenQueue()}
          flex={sideBySide ? 1.25 : undefined}
        >
          {!snapshot ? (
            <LoadingRows />
          ) : snapshot.cases === null ? (
            <Message live>
              {tr(
                "Không tải được hồ sơ. Hãy làm mới dữ liệu.",
                "Could not load cases. Please refresh.",
              )}
            </Message>
          ) : snapshot.cases.length === 0 ? (
            <Message>
              {tr(
                "Không có tranh chấp hoặc tin bị báo cáo đang chờ.",
                "No pending disputes or reported posts.",
              )}
            </Message>
          ) : (
            snapshot.cases.map((row) => {
              const isDispute = row.claim_id !== null;
              const kind = isDispute
                ? tr("Tranh chấp bàn giao", "Handover dispute")
                : tr("Tin bị báo cáo", "Reported post");
              const reference = row.id.slice(0, 8).toUpperCase();
              const title =
                row.report?.title ??
                (isDispute
                  ? tr("Hồ sơ bàn giao", "Handover case")
                  : tr("Tin đăng", "Report"));
              return (
                <OverviewLink
                  key={row.id}
                  label={`${tr("Mở hồ sơ", "Open case")}: ${title}, ${kind}, #${reference}`}
                  onPress={() => onOpenCase(row)}
                  divider
                >
                  <Glyph
                    icon={isDispute ? "handshake" : "documents"}
                    pending
                    tone={isDispute ? "amber" : "neutral"}
                  />
                  <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                    <View style={[styles.row, { gap: 6 }]}>
                      <StatusBadge
                        label={kind}
                        tone={isDispute ? "amber" : "neutral"}
                        uppercase={false}
                      />
                      <Text
                        style={[
                          styles.muted,
                          { fontFamily: font.mono, fontSize: 11.5 },
                        ]}
                      >
                        #{reference}
                      </Text>
                    </View>
                    <Text style={styles.label} numberOfLines={1}>
                      {title}
                    </Text>
                    <Text
                      style={[
                        styles.muted,
                        { fontSize: 12, fontFamily: font.mono },
                      ]}
                    >
                      {waitTime(row.created_at, snapshot.checkedAt, isEn)} ·{" "}
                      {date(row.created_at)}
                    </Text>
                  </View>
                </OverviewLink>
              );
            })
          )}
        </OverviewPanel>

        <OverviewPanel
          title={tr("Hoạt động gần đây", "Recent activity")}
          description={tr(
            "Các thao tác được ghi trong nhật ký quản trị",
            "Latest actions recorded in the audit log",
          )}
          link={tr("Mở nhật ký quản trị", "Open audit log")}
          onOpen={onOpenAudit}
          flex={sideBySide ? 1 : undefined}
        >
          {!snapshot ? (
            <LoadingRows />
          ) : snapshot.activity === null ? (
            <Message live>
              {tr(
                "Không tải được hoạt động. Hãy làm mới dữ liệu.",
                "Could not load activity. Please refresh.",
              )}
            </Message>
          ) : snapshot.activity.length === 0 ? (
            <Message>
              {tr("Chưa có thao tác được ghi lại.", "No actions logged yet.")}
            </Message>
          ) : (
            snapshot.activity.map((entry) => (
              <View
                key={entry.id}
                style={{
                  flexDirection: "row",
                  alignItems: "flex-start",
                  gap: space.md,
                  paddingHorizontal: space.lg,
                  paddingVertical: 13,
                  borderTopWidth: 1,
                  borderColor: colors.line,
                }}
              >
                <Glyph icon="clock" />
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <Text style={styles.label} numberOfLines={1}>
                    {entry.title}
                  </Text>
                  <Text style={[styles.muted, { fontSize: 12 }]}>
                    {entry.actor} ·{" "}
                    <Text style={{ fontFamily: font.mono }}>
                      {date(entry.created_at)}
                    </Text>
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

function MetricBentoCard({
  label,
  detail,
  icon,
  pending,
  tone,
  compact,
  quantity,
  descriptionId,
  isDark,
  onPress,
}: {
  label: string;
  detail: string;
  icon: IconName;
  pending: boolean;
  tone: "amber" | "emerald" | "red";
  compact: boolean;
  quantity: ReactNode;
  descriptionId: string;
  isDark: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-describedby={descriptionId}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => ({
        backgroundColor: pressed
          ? colors.surfaceHover
          : hovered
            ? isDark
              ? "#17171a"
              : colors.surface
            : colors.card,
        borderWidth: 1,
        borderColor: focused
          ? colors.focus
          : hovered
            ? isDark
              ? "#38383f"
              : colors.inputLine
            : colors.line,
        borderRadius: radius.card,
        padding: 16,
        gap: compact ? space.sm : 12,
        flexDirection: compact ? "row" : "column",
        alignItems: compact ? "center" : "stretch",
        transform: pressed ? [{ scale: 0.99 }] : undefined,
      })}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: space.sm,
          flex: compact ? 1 : undefined,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
          <Glyph icon={icon} pending={pending} tone={tone} />
          <Text style={[styles.label, { flex: 1 }]} numberOfLines={1}>
            {label}
          </Text>
        </View>
        {!compact && (
          <View
            style={
              hovered && Platform.OS === "web"
                ? { transform: [{ translateX: 3 }] }
                : undefined
            }
          >
            <Icon
              name="chevronRight"
              size={14}
              color={hovered ? colors.ink : colors.muted}
            />
          </View>
        )}
      </View>

      {!compact ? (
        <View style={{ gap: 4 }}>
          {quantity}
          <Text style={[styles.muted, { fontSize: 12.5 }]} numberOfLines={1}>
            {detail}
          </Text>
        </View>
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {quantity}
          <Icon name="chevronRight" size={14} color={colors.muted} />
        </View>
      )}
    </Pressable>
  );
}

function LoadingRows() {
  const { colors } = useTheme();
  return (
    <View>
      {[0, 1].map((i) => (
        <View
          key={i}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: space.md,
            padding: space.lg,
            borderTopWidth: 1,
            borderColor: colors.line,
          }}
        >
          <SkeletonBox style={{ width: 32, height: 32, borderRadius: 6 }} />
          <View style={{ flex: 1, gap: 6 }}>
            <SkeletonBox style={{ width: "68%", height: 14, borderRadius: 4 }} />
            <SkeletonBox style={{ width: "42%", height: 11, borderRadius: 4 }} />
          </View>
        </View>
      ))}
    </View>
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
      <View style={{ padding: space.lg, gap: 3 }}>
        <Text accessibilityRole="header" aria-level={3} style={styles.h2}>
          {title}
        </Text>
        <Text style={[styles.muted, { fontSize: 12.5 }]}>{description}</Text>
      </View>
      {children}
      <OverviewLink label={link} onPress={onOpen} divider>
        <Text style={[styles.label, { flex: 1, fontSize: 13 }]}>{link}</Text>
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

function Glyph({
  icon,
  pending,
  tone = "amber",
}: {
  icon: IconName;
  pending?: boolean;
  tone?: "amber" | "emerald" | "red" | "neutral";
}) {
  const { colors } = useTheme();
  const bg = !pending
    ? colors.surface
    : tone === "amber"
      ? colors.amberSoft
      : tone === "red"
        ? colors.redSoft
        : tone === "emerald"
          ? colors.emeraldSoft
          : colors.surface;
  const border = !pending
    ? colors.line
    : tone === "amber"
      ? colors.amberBorder
      : tone === "red"
        ? colors.redBorder
        : tone === "emerald"
          ? colors.emeraldBorder
          : colors.line;
  const fg = !pending
    ? colors.muted
    : tone === "amber"
      ? colors.amber
      : tone === "red"
        ? colors.red
        : tone === "emerald"
          ? colors.emerald
          : colors.ink;

  return (
    <View
      style={{
        width: 32,
        height: 32,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radius.sm,
        backgroundColor: bg,
        borderWidth: 1,
        borderColor: border,
      }}
    >
      <Icon name={icon} size={15} color={fg} />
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
  const { colors, isDark } = useTheme();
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
          borderWidth: 1,
          borderColor: focused ? colors.focus : "transparent",
          minHeight: 46,
          flexDirection: "row",
          alignItems: "center",
          gap: space.md,
          paddingHorizontal: space.lg,
          paddingVertical: 11,
          backgroundColor: pressed
            ? colors.surfaceHover
            : hovered
              ? isDark
                ? "#18181c"
                : colors.surface
              : colors.card,
        })}
      >
        {children}
        <View
          style={
            hovered && Platform.OS === "web"
              ? { transform: [{ translateX: 3 }] }
              : undefined
          }
        >
          <Icon
            name="chevronRight"
            size={14}
            color={hovered ? colors.ink : colors.muted}
          />
        </View>
      </Pressable>
    </View>
  );
}
