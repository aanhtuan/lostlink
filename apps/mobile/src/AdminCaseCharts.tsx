import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { rpc } from "./client";
import { CountUpNumber, FadeInView, SkeletonBox } from "./motion";
import { font, radius, space, useTheme } from "./theme";
import { Button, Card, useI18n, useStyles } from "./ui";

type Day<Key extends string> = { day: string } & Record<Key, number>;
type Series<Key extends string> = {
  key: Key;
  vi: string;
  en: string;
  color: "amber" | "emerald";
};

const caseSeries = [
  { key: "received", vi: "Tiếp nhận", en: "Received", color: "amber" },
  { key: "processed", vi: "Đã xử lý", en: "Resolved", color: "emerald" },
] as const;

const postSeries = [
  { key: "lost", vi: "Báo mất", en: "Lost", color: "amber" },
  { key: "found", vi: "Nhặt được", en: "Found", color: "emerald" },
] as const;

const formatDay = (day: string) => day.slice(8, 10) + "/" + day.slice(5, 7);

type ChartPeriod = { version: number; days: string; flex?: number };

export function CaseActivityChart(props: ChartPeriod) {
  const { tr } = useI18n();
  return (
    <DailyActivityChart
      {...props}
      endpoint="admin_case_activity"
      title={tr("Lưu lượng hồ sơ", "Case Volume")}
      description={tr(
        "Tranh chấp và tin bị báo cáo theo ngày",
        "Daily disputes & reported posts",
      )}
      series={caseSeries}
      empty={tr(
        "Không có hồ sơ được tiếp nhận hoặc xử lý trong khoảng này.",
        "No cases received or resolved in this range.",
      )}
      detailLabel={tr("số liệu theo ngày", "daily breakdown")}
      detailId="admin-activity-days"
    />
  );
}

export function PostActivityChart(props: ChartPeriod) {
  const { tr } = useI18n();
  return (
    <DailyActivityChart
      {...props}
      endpoint="admin_post_activity"
      title={tr("Tin đăng mới", "New Reports")}
      description={tr(
        "Theo ngày tạo · Bao gồm cả tin đã ẩn",
        "By creation date · Includes hidden posts",
      )}
      series={postSeries}
      stacked
      empty={tr(
        "Không có tin đăng mới trong khoảng này.",
        "No new reports in this range.",
      )}
      detailLabel={tr("số tin theo ngày", "daily post counts")}
      detailId="admin-post-activity-days"
    />
  );
}

function DailyActivityChart<Key extends string>({
  version,
  days,
  flex,
  endpoint,
  title,
  description,
  series,
  stacked = false,
  empty,
  detailLabel,
  detailId,
}: ChartPeriod & {
  endpoint: "admin_case_activity" | "admin_post_activity";
  title: string;
  description: string;
  series: readonly Series<Key>[];
  stacked?: boolean;
  empty: string;
  detailLabel: string;
  detailId: string;
}) {
  const { colors, isDark } = useTheme();
  const styles = useStyles();
  const { tr, dateLocale } = useI18n();
  const [details, setDetails] = useState(false);
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    rows: Day<Key>[] | null;
  }>();
  const key = `${version}:${days}:${retry}`;

  useEffect(() => {
    let active = true;
    void rpc<Day<Key>[]>(endpoint, { p_days: Number(days) }).then(
      (rows) => {
        if (active) setResult({ key, rows });
      },
      () => {
        if (active) setResult({ key, rows: null });
      },
    );
    return () => {
      active = false;
    };
  }, [key, days, endpoint]);

  const rows = result?.key === key ? result.rows : undefined;
  const peak = Math.max(
    0,
    ...(rows ?? []).map((row) =>
      stacked
        ? series.reduce((sum, { key: k }) => sum + row[k], 0)
        : Math.max(...series.map(({ key: k }) => row[k])),
    ),
  );
  const step = Math.max(1, Math.ceil(peak / 3));
  const ceiling = step * 3;
  const totals = series.map(({ key: k }) =>
    (rows ?? []).reduce((sum, row) => sum + row[k], 0),
  );
  const activeRow = hoveredDay
    ? rows?.find((r) => r.day === hoveredDay)
    : undefined;

  return (
    <FadeInView duration={400} distance={10} style={{ flex, minWidth: 0 }}>
      <Card style={{ flex: 1, minWidth: 0, padding: space.lg, gap: space.md }}>
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: space.sm,
          }}
        >
          <View style={{ gap: 3 }}>
            <Text accessibilityRole="header" aria-level={3} style={styles.h2}>
              {title}
            </Text>
            <Text style={[styles.muted, { fontSize: 12.5 }]}>{description}</Text>
          </View>

          {activeRow && (
            <View
              style={{
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.line,
                borderRadius: radius.xs,
                paddingHorizontal: 9,
                paddingVertical: 4,
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
              }}
            >
              <Text
                style={{
                  fontFamily: font.mono,
                  fontSize: 11.5,
                  fontWeight: "600",
                  color: colors.ink,
                }}
              >
                {formatDay(activeRow.day)}
              </Text>
              {series.map(({ key: sKey, vi, en, color }) => (
                <Text
                  key={sKey}
                  style={{
                    fontFamily: font.mono,
                    fontSize: 11.5,
                    color: colors[color],
                  }}
                >
                  {tr(vi, en)}: {activeRow[sKey]}
                </Text>
              ))}
            </View>
          )}
        </View>

        {rows === undefined ? (
          <View accessibilityRole="status" style={{ gap: space.md }}>
            <SkeletonBox style={{ width: "48%", height: 18, borderRadius: 4 }} />
            <SkeletonBox
              style={{ width: "100%", height: 150, borderRadius: radius.sm }}
            />
          </View>
        ) : rows === null ? (
          <View style={{ gap: space.sm, alignItems: "flex-start" }}>
            <Text accessibilityRole="status" style={styles.muted}>
              {tr("Chưa tải được biểu đồ.", "Could not load chart.")}
            </Text>
            <Button
              title={tr("Tải lại biểu đồ", "Retry chart")}
              secondary
              onPress={() => setRetry((attempt) => attempt + 1)}
            />
          </View>
        ) : (
          <>
            <View
              style={[styles.row, { gap: space.lg }]}
              accessibilityRole="status"
            >
              {stacked && (
                <Text
                  style={[
                    styles.label,
                    { fontFamily: font.mono, fontSize: 17, lineHeight: 24 },
                  ]}
                >
                  {totals
                    .reduce((sum, count) => sum + count, 0)
                    .toLocaleString(dateLocale)}{" "}
                  <Text
                    style={[
                      styles.muted,
                      { fontFamily: font.sans, fontSize: 13 },
                    ]}
                  >
                    {tr("tin mới", "new posts")}
                  </Text>
                </Text>
              )}
              {series.map(({ key: seriesKey, vi, en, color }, index) => (
                <View key={seriesKey} style={[styles.row, { gap: 6 }]}>
                  <View
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 2,
                      backgroundColor: colors[color],
                    }}
                  />
                  <Text style={[styles.muted, { fontSize: 12.5 }]}>
                    {tr(vi, en)}:{" "}
                    <Text
                      style={[
                        styles.label,
                        { fontFamily: font.mono, fontSize: 12.5 },
                      ]}
                    >
                      {totals[index].toLocaleString(dateLocale)}
                    </Text>
                  </Text>
                </View>
              ))}
            </View>

            {peak > 0 ? (
              <View aria-hidden style={{ height: 164, marginTop: space.xs }}>
                {/* Gridlines */}
                <View
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 20,
                    justifyContent: "space-between",
                  }}
                >
                  {[ceiling, step * 2, step, 0].map((tick) => (
                    <View
                      key={tick}
                      style={{
                        flexDirection: "row",
                        height: 1,
                        alignItems: "center",
                        gap: space.sm,
                      }}
                    >
                      <Text
                        style={[
                          styles.muted,
                          {
                            width: 28,
                            textAlign: "right",
                            fontSize: 10,
                            fontFamily: font.mono,
                          },
                        ]}
                      >
                        {tick}
                      </Text>
                      <View
                        style={{
                          flex: 1,
                          borderTopWidth: 1,
                          borderColor: colors.line,
                        }}
                      />
                    </View>
                  ))}
                </View>

                {/* Interactive Bar Columns */}
                <View
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 36,
                    right: 0,
                    bottom: 20,
                    flexDirection: "row",
                  }}
                >
                  {rows.map((row) => {
                    const isHovered = hoveredDay === row.day;
                    return (
                      <Pressable
                        key={row.day}
                        onHoverIn={() => setHoveredDay(row.day)}
                        onHoverOut={() =>
                          setHoveredDay((cur) =>
                            cur === row.day ? null : cur,
                          )
                        }
                        style={{
                          flex: 1,
                          flexDirection: stacked ? "column-reverse" : "row",
                          minWidth: 0,
                          justifyContent: stacked ? "flex-start" : "center",
                          alignItems: stacked ? "center" : "flex-end",
                          gap: stacked ? 1 : 2,
                          borderRadius: 4,
                          backgroundColor: isHovered
                            ? isDark
                              ? "rgba(255,255,255,0.035)"
                              : "rgba(20,20,19,0.035)"
                            : "transparent",
                        }}
                      >
                        {series.map(({ key: seriesKey, color }) => (
                          <View
                            key={seriesKey}
                            style={{
                              width: stacked ? "62%" : "32%",
                              maxWidth: stacked ? 28 : 16,
                              height: `${(row[seriesKey] / ceiling) * 100}%`,
                              backgroundColor: colors[color],
                              opacity:
                                hoveredDay && !isHovered ? 0.52 : 0.92,
                              borderTopLeftRadius: 2,
                              borderTopRightRadius: 2,
                            }}
                          />
                        ))}
                      </Pressable>
                    );
                  })}
                </View>

                {/* X-axis Labels */}
                <View
                  style={{
                    position: "absolute",
                    bottom: -2,
                    left: 36,
                    right: 0,
                    height: 16,
                  }}
                >
                  {rows.length > 0 &&
                    [0, Math.floor(rows.length / 2), rows.length - 1].map(
                      (index) => (
                        <Text
                          key={index}
                          style={[
                            styles.muted,
                            {
                              position: "absolute",
                              left: `${((index + 0.5) / rows.length) * 100}%`,
                              width: 38,
                              transform: [{ translateX: -19 }],
                              textAlign: "center",
                              fontSize: 10,
                              fontFamily: font.mono,
                            },
                          ]}
                        >
                          {formatDay(rows[index].day)}
                        </Text>
                      ),
                    )}
                </View>
              </View>
            ) : (
              <View
                style={{
                  padding: space.lg,
                  borderRadius: radius.sm,
                  borderWidth: 1,
                  borderColor: colors.line,
                  backgroundColor: colors.surface,
                }}
              >
                <Text style={styles.muted}>{empty}</Text>
              </View>
            )}

            <View style={{ alignItems: "flex-start" }}>
              <Button
                title={`${details ? tr("Ẩn", "Hide") : tr("Xem", "Show")} ${detailLabel}`}
                expanded={details}
                secondary
                onPress={() => setDetails((show) => !show)}
              />
            </View>

            {details && (
              <View
                testID={detailId}
                style={{
                  borderWidth: 1,
                  borderColor: colors.line,
                  borderRadius: radius.sm,
                  overflow: "hidden",
                }}
              >
                {rows.map((row, idx) => (
                  <Text
                    key={row.day}
                    style={[
                      styles.muted,
                      {
                        fontFamily: font.mono,
                        fontSize: 12,
                        borderTopWidth: idx === 0 ? 0 : 1,
                        borderColor: colors.line,
                        paddingHorizontal: space.md,
                        paddingVertical: 8,
                        backgroundColor:
                          idx % 2 === 1 ? colors.surface : colors.card,
                      },
                    ]}
                  >
                    {[
                      formatDay(row.day),
                      ...series.map(
                        ({ key: k, vi, en }) =>
                          `${tr(vi, en)}: ${row[k].toLocaleString(dateLocale)}`,
                      ),
                    ].join(" · ")}
                  </Text>
                ))}
              </View>
            )}
          </>
        )}
      </Card>
    </FadeInView>
  );
}

export function PendingBreakdown({
  counts,
  labels,
  total,
  flex,
}: {
  counts?: (number | null)[];
  labels: readonly string[];
  total?: number;
  flex?: number;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { tr } = useI18n();
  const tones = [colors.amber, colors.emerald, colors.red];

  return (
    <FadeInView delay={70} duration={400} distance={10} style={{ flex, minWidth: 0 }}>
      <Card style={{ flex: 1, minWidth: 0, padding: space.lg, gap: space.lg }}>
        <View style={{ gap: 3 }}>
          <Text accessibilityRole="header" aria-level={3} style={styles.h2}>
            {tr("Cơ cấu việc đang chờ", "Pending Breakdown")}
          </Text>
          <Text style={[styles.muted, { fontSize: 12.5 }]}>
            {tr(
              "Hàng đợi hiện tại · Gồm cả khiếu nại",
              "Current queue · Includes appeals",
            )}
          </Text>
        </View>

        <View style={{ gap: 10 }}>
          {!counts ? (
            <SkeletonBox style={{ width: "55%", height: 26, borderRadius: 5 }} />
          ) : total === undefined ? (
            <Text accessibilityRole="status" style={styles.muted}>
              {tr("Chưa có đủ số liệu", "Insufficient data")}
            </Text>
          ) : (
            <View
              accessibilityRole="status"
              style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}
            >
              <CountUpNumber
                value={total}
                style={{
                  fontFamily: font.mono,
                  fontSize: 26,
                  lineHeight: 30,
                  fontWeight: "600",
                  color: colors.ink,
                }}
              />
              <Text style={styles.muted}>
                {tr("việc đang chờ", "pending items")}
              </Text>
            </View>
          )}

          {total !== undefined && (
            <View
              aria-hidden
              style={{
                height: 8,
                borderRadius: 4,
                overflow: "hidden",
                flexDirection: "row",
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.line,
                gap: 2,
              }}
            >
              {counts?.map((count, index) =>
                count ? (
                  <View
                    key={labels[index]}
                    style={{ flex: count, backgroundColor: tones[index] }}
                  />
                ) : null,
              )}
            </View>
          )}
        </View>

        <View style={{ gap: 10 }}>
          {labels.map((label, index) => (
            <View
              key={label}
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                gap: space.sm,
                paddingTop: index === 0 ? 0 : 10,
                borderTopWidth: index === 0 ? 0 : 1,
                borderColor: colors.line,
              }}
            >
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 2,
                  backgroundColor: tones[index],
                }}
              />
              <Text style={[styles.muted, { flex: 1, fontSize: 13 }]}>
                {label}
              </Text>
              <Text
                accessibilityLabel={
                  counts?.[index] === null
                    ? tr("Không tải được số lượng", "Failed to load count")
                    : undefined
                }
                style={[styles.label, { fontFamily: font.mono, fontSize: 13 }]}
              >
                {counts?.[index] ?? "—"}
              </Text>
            </View>
          ))}
        </View>
      </Card>
    </FadeInView>
  );
}
