import { useCallback, useEffect, useState } from "react";
import { Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { supabase, unwrap, rpc } from "../src/client";
import { space, useTheme } from "../src/theme";
import { Icon } from "../src/icons";
import { FadeInView, PulseDot } from "../src/motion";
import { useUnreadNotifications } from "../src/unreadNotifications";
import {
  Button,
  Card,
  EmptyState,
  ErrorText,
  Gate,
  Page,
  Pagination,
  useAction,
  useI18n,
  useStyles,
} from "../src/ui";

const PAGE_SIZE = 15;
let listChannelSequence = 0;

type Notice = {
  id: string;
  title: string;
  body?: string | null;
  claim_id: string | null;
  report_id: string | null;
  is_read: boolean;
  created_at: string;
};

export default function Notifications() {
  const { tr } = useI18n();
  return (
    <Page
      title={tr("Thông báo của bạn", "Notifications")}
      subtitle={tr(
        "Cập nhật về tin đăng, yêu cầu nhận đồ, tin nhắn và lịch hẹn giao trả.",
        "Updates on posts, claims, private messages, and handover appointments.",
      )}
    >
      <Gate>
        <List />
      </Gate>
    </Page>
  );
}

function List() {
  const { refresh } = useUnreadNotifications();
  const { colors } = useTheme();
  const { tr, dateLocale } = useI18n();
  const s = useStyles();
  const [rows, setRows] = useState<Notice[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const a = useAction();

  async function load(nextPage = page) {
    const from = (nextPage - 1) * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;
    const res = await supabase
      .from("notifications")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(from, to);
    setRows(unwrap(res) as Notice[]);
    setTotalCount(typeof res.count === "number" ? res.count : null);
    setPage(nextPage);
  }

  useFocusEffect(
    useCallback(() => {
      a.run(() => load(1));
    }, []),
  );

  useEffect(() => {
    const c = supabase
      .channel(`notification-list:${++listChannelSequence}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications" },
        () => {
          load(1).catch(() => {});
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(c);
    };
  }, []);

  const totalPages =
    totalCount && totalCount > 0 ? Math.ceil(totalCount / PAGE_SIZE) : 1;

  return (
    <>
      <ErrorText error={a.error} />
      <View style={[s.row, { justifyContent: "flex-end" }]}>
        <Button
          title={tr("Làm mới", "Refresh")}
          icon="refresh"
          secondary
          disabled={a.busy}
          onPress={() => a.run(() => load(page))}
        />
      </View>
      {!rows.length && (
        <Card>
          <EmptyState
            icon="bell"
            title={tr("Bạn chưa có thông báo mới", "No notifications yet")}
            description={tr(
              "Khi có cập nhật về đồ vật hoặc yêu cầu của bạn, thông báo sẽ xuất hiện tại đây.",
              "Updates about your items or claims will appear here.",
            )}
          />
        </Card>
      )}
      <View style={{ gap: space.md }}>
        {rows.map((n, index) => (
          <FadeInView
            key={n.id}
            delay={Math.min(index * 32, 220)}
            duration={260}
          >
            <Card
              testID={`notification-${n.id}`}
              style={[
                { padding: space.lg, gap: space.md },
                !n.is_read && {
                  backgroundColor: colors.surface,
                  borderColor: colors.inputLine,
                },
              ]}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  gap: space.md,
                  flexWrap: "wrap",
                }}
              >
                <View style={{ flex: 1, minWidth: 220, gap: 6 }}>
                  <View style={[s.row, { gap: 8 }]}>
                    {!n.is_read && <PulseDot color={colors.emerald} size={7} />}
                    <Text
                      accessibilityRole="header"
                      aria-level={2}
                      style={[s.h2, { fontSize: 16.5, flex: 1 }]}
                    >
                      {n.title}
                    </Text>
                  </View>
                  {n.body ? <Text style={s.text}>{n.body}</Text> : null}
                  <View style={[s.row, { gap: 5 }]}>
                    <Icon name="clock" size={13} color={colors.muted} />
                    <Text style={s.muted}>
                      {new Date(n.created_at).toLocaleString(dateLocale)}
                    </Text>
                  </View>
                </View>
                <Button
                  title={tr("Xem cập nhật", "View update")}
                  icon="chevronRight"
                  secondary
                  onPress={() =>
                    a.run(async () => {
                      await rpc("mark_notification", { p_id: n.id });
                      refresh();
                      if (n.claim_id)
                        router.push({
                          pathname: "/claim/[id]",
                          params: { id: n.claim_id },
                        });
                      else if (n.report_id)
                        router.push({
                          pathname: "/report/[id]",
                          params: { id: n.report_id },
                        });
                      else await load(page);
                    })
                  }
                />
              </View>
            </Card>
          </FadeInView>
        ))}
      </View>
      <Pagination
        page={page}
        totalPages={totalPages}
        totalItems={totalCount}
        busy={a.busy}
        onChange={(next) => a.run(() => load(next))}
      />
    </>
  );
}
