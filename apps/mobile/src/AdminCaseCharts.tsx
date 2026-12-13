import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { rpc } from "./client";
import { font, radius, space, useTheme } from "./theme";
import { Button, Card, useI18n, useStyles } from "./ui";

type Day<Key extends string> = { day: string } & Record<Key, number>;
type Series<Key extends string> = {
  key: Key;
  label: string;
  color: "amber" | "emerald";
};
const caseSeries = [
  { key: "received", label: "Tiếp nhận", color: "amber" },
  { key: "processed", label: "Đã xử lý", color: "emerald" },
] as const;
const postSeries = [
  { key: "lost", label: "Báo mất", color: "amber" },
  { key: "found", label: "Nhặt được", color: "emerald" },
] as const;
const formatDay = (day: string) => day.slice(8, 10) + "/" + day.slice(5, 7);

type ChartPeriod = { version: number; days: string; flex?: number };

export function CaseActivityChart(props: ChartPeriod) {
  return (
    <DailyActivityChart
      {...props}
      endpoint="admin_case_activity"
      title="Lưu lượng hồ sơ"
      description="Tranh chấp và tin bị báo cáo theo ngày"
      series={caseSeries}
      empty="Không có hồ sơ được tiếp nhận hoặc xử lý trong khoảng này."
      detailLabel="số liệu theo ngày"
      detailId="admin-activity-days"
    />
  );
}

export function PostActivityChart(props: ChartPeriod) {
  return (
    <DailyActivityChart
      {...props}
      endpoint="admin_post_activity"
      title="Tin đăng mới"
      description="Theo ngày tạo · Bao gồm cả tin đã ẩn"
      series={postSeries}
      stacked
      empty="Không có tin đăng mới trong khoảng này."
      detailLabel="số tin theo ngày"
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
  const { colors } = useTheme();
  const styles = useStyles();
  const { dateLocale } = useI18n();
  const [details, setDetails] = useState(false);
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
        ? series.reduce((sum, { key }) => sum + row[key], 0)
        : Math.max(...series.map(({ key }) => row[key])),
    ),
  );
  const step = Math.max(1, Math.ceil(peak / 3));
  const ceiling = step * 3;
  const totals = series.map(({ key }) =>
    (rows ?? []).reduce((sum, row) => sum + row[key], 0),
  );

  return (
    <Card style={{ flex, minWidth: 0, padding: space.lg, gap: space.md }}>
      <View style={{ gap: space.xs }}>
        <Text accessibilityRole="header" aria-level={3} style={styles.h2}>
          {title}
        </Text>
        <Text style={styles.muted}>{description}</Text>
      </View>
      {rows === undefined ? (
        <Text accessibilityRole="status" style={styles.muted}>
          Đang tải biểu đồ…
        </Text>
      ) : rows === null ? (
        <View style={{ gap: space.sm, alignItems: "flex-start" }}>
          <Text accessibilityRole="status" style={styles.muted}>
            Chưa tải được biểu đồ.
          </Text>
          <Button
            title="Tải lại biểu đồ"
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
              <Text style={[styles.label, { fontSize: 17, lineHeight: 24 }]}>
                {totals
                  .reduce((sum, count) => sum + count, 0)
                  .toLocaleString(dateLocale)}{" "}
                tin mới
              </Text>
            )}
            {series.map(({ key: seriesKey, label, color }, index) => (
              <View key={seriesKey} style={[styles.row, { gap: space.xs }]}>
                <View
                  style={{
                    width: 9,
                    height: 9,
                    borderRadius: 3,
                    backgroundColor: colors[color],
                  }}
                />
                <Text style={styles.muted}>
                  {label}:{" "}
                  <Text style={styles.label}>
                    {totals[index].toLocaleString(dateLocale)}
                  </Text>
                </Text>
              </View>
            ))}
          </View>
          {peak > 0 ? (
            <View aria-hidden style={{ height: 160, marginTop: space.sm }}>
              <View
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 18,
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
                        { width: 30, textAlign: "right", fontSize: 10 },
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
              <View
                style={{
                  position: "absolute",
                  top: 0,
                  left: 38,
                  right: 0,
                  bottom: 18,
                  flexDirection: "row",
                }}
              >
                {rows.map((row) => (
                  <View
                    key={row.day}
                    style={{
                      flex: 1,
                      flexDirection: stacked ? "column-reverse" : "row",
                      minWidth: 0,
                      justifyContent: stacked ? "flex-start" : "center",
                      alignItems: stacked ? "center" : "flex-end",
                      gap: stacked ? 0 : 1,
                    }}
                  >
                    {series.map(({ key: seriesKey, color }) => (
                      <View
                        key={seriesKey}
                        style={{
                          width: stacked ? "67%" : "33%",
                          maxWidth: stacked ? 30 : 17,
                          height: `${(row[seriesKey] / ceiling) * 100}%`,
                          backgroundColor: colors[color],
                          borderTopLeftRadius: stacked ? 0 : 2,
                          borderTopRightRadius: stacked ? 0 : 2,
                        }}
                      />
                    ))}
                  </View>
                ))}
              </View>
              <View
                style={{
                  position: "absolute",
                  bottom: -4,
                  left: 38,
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
                            width: 34,
                            transform: [{ translateX: -17 }],
                            textAlign: "center",
                            fontSize: 10,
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
                backgroundColor: colors.surface,
              }}
            >
              <Text style={styles.muted}>{empty}</Text>
            </View>
          )}
          <View style={{ alignItems: "flex-start" }}>
            <Button
              title={`${details ? "Ẩn" : "Xem"} ${detailLabel}`}
              expanded={details}
              secondary
              onPress={() => setDetails((show) => !show)}
            />
          </View>
          {details && (
            <View testID={detailId} style={{ gap: space.xs }}>
              {rows.map((row) => (
                <Text
                  key={row.day}
                  style={[
                    styles.muted,
                    {
                      borderTopWidth: 1,
                      borderColor: colors.line,
                      paddingVertical: space.sm,
                    },
                  ]}
                >
                  {[
                    formatDay(row.day),
                    ...series.map(
                      ({ key, label }) =>
                        `${label}: ${row[key].toLocaleString(dateLocale)}`,
                    ),
                  ].join(" · ")}
                </Text>
              ))}
            </View>
          )}
        </>
      )}
    </Card>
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
  const tones = [colors.amber, colors.emerald, colors.muted];
  return (
    <Card style={{ flex, minWidth: 0, padding: space.lg, gap: space.lg }}>
      <View style={{ gap: space.xs }}>
        <Text accessibilityRole="header" aria-level={3} style={styles.h2}>
          Cơ cấu việc đang chờ
        </Text>
        <Text style={styles.muted}>Hàng đợi hiện tại · Gồm cả khiếu nại</Text>
      </View>
      <View style={{ gap: space.sm }}>
        <Text
          accessibilityRole="status"
          style={[styles.label, { fontSize: 20, lineHeight: 29 }]}
        >
          {!counts
            ? "Đang cập nhật…"
            : total === undefined
              ? "Chưa có đủ số liệu"
              : `${total} việc đang chờ`}
        </Text>
        {total !== undefined && (
          <View
            aria-hidden
            style={{
              height: 10,
              borderRadius: 5,
              overflow: "hidden",
              flexDirection: "row",
              backgroundColor: colors.surface,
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
      {labels.map((label, index) => (
        <View
          key={label}
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            gap: space.sm,
          }}
        >
          <View
            style={{
              width: 8,
              height: 8,
              borderRadius: 3,
              backgroundColor: tones[index],
            }}
          />
          <Text style={[styles.muted, { flex: 1 }]}>{label}</Text>
          <Text
            accessibilityLabel={
              counts?.[index] === null ? "Không tải được số lượng" : undefined
            }
            style={[styles.label, { fontFamily: font.mono }]}
          >
            {counts?.[index] ?? "—"}
          </Text>
        </View>
      ))}
    </Card>
  );
}
