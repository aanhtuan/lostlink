import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { rpc } from "./client";
import { font, radius, space, useTheme } from "./theme";
import { Button, Card, Chips, useStyles } from "./ui";

type Day = { day: string; received: number; processed: number };
const series = [
  { key: "received", label: "Tiếp nhận", color: "amber" },
  { key: "processed", label: "Đã xử lý", color: "emerald" },
] as const;
const windows = { "7": "7 ngày", "14": "14 ngày", "30": "30 ngày" };
const formatDay = (day: string) => day.slice(8, 10) + "/" + day.slice(5, 7);

export function CaseActivityChart({
  version,
  flex,
}: {
  version: number;
  flex?: number;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [days, setDays] = useState("7");
  const [details, setDetails] = useState(false);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{ key: string; rows: Day[] | null }>();
  const key = `${version}:${days}:${retry}`;
  useEffect(() => {
    let active = true;
    void rpc<Day[]>("admin_case_activity", { p_days: Number(days) }).then(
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
  }, [key, days]);
  const rows = result?.key === key ? result.rows : undefined;
  const peak = Math.max(
    0,
    ...(rows ?? []).flatMap((row) => [row.received, row.processed]),
  );
  const step = Math.max(1, Math.ceil(peak / 3));
  const ceiling = step * 3;

  return (
    <Card style={{ flex, minWidth: 0, padding: space.lg, gap: space.md }}>
      <View style={{ gap: space.xs }}>
        <Text accessibilityRole="header" aria-level={3} style={styles.h2}>
          Lưu lượng hồ sơ
        </Text>
        <Text style={styles.muted}>
          Tranh chấp và tin bị báo cáo theo ngày · Giờ Việt Nam
        </Text>
      </View>
      <Chips value={days} options={windows} onChange={setDays} />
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
            {series.map(({ key: seriesKey, label, color }) => (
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
                    {rows.reduce((sum, row) => sum + row[seriesKey], 0)}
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
                      flexDirection: "row",
                      minWidth: 0,
                      justifyContent: "center",
                      alignItems: "flex-end",
                      gap: 1,
                    }}
                  >
                    {series.map(({ key: seriesKey, color }) => (
                      <View
                        key={seriesKey}
                        style={{
                          width: "33%",
                          maxWidth: 17,
                          height: `${(row[seriesKey] / ceiling) * 100}%`,
                          backgroundColor: colors[color],
                          borderTopLeftRadius: 2,
                          borderTopRightRadius: 2,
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
                  flexDirection: "row",
                  justifyContent: "space-between",
                }}
              >
                {rows.length > 0 &&
                  [0, Math.floor(rows.length / 2), rows.length - 1].map(
                    (index) => (
                      <Text
                        key={index}
                        style={[styles.muted, { fontSize: 10 }]}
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
              <Text style={styles.muted}>
                Không có hồ sơ được tiếp nhận hoặc xử lý trong khoảng này.
              </Text>
            </View>
          )}
          <View style={{ alignItems: "flex-start" }}>
            <Button
              title={details ? "Ẩn số liệu theo ngày" : "Xem số liệu theo ngày"}
              secondary
              onPress={() => setDetails((show) => !show)}
            />
          </View>
          {details && (
            <View testID="admin-activity-days" style={{ gap: space.xs }}>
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
                  {formatDay(row.day)} · Tiếp nhận: {row.received} · Đã xử lý:{" "}
                  {row.processed}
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
