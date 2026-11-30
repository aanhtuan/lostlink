import { useCallback, useEffect, useState } from "react";
import { Text } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { supabase, unwrap, rpc } from "../src/client";
import {
  Button,
  Card,
  EmptyState,
  ErrorText,
  Gate,
  Page,
  styles,
  useAction,
} from "../src/ui";
type Notice = {
  id: string;
  title: string;
  claim_id: string | null;
  report_id: string | null;
  is_read: boolean;
  created_at: string;
};
export default function Notifications() {
  return (
    <Page
      title="Thông báo của bạn"
      subtitle="Cập nhật về yêu cầu nhận đồ, tin nhắn và lịch hẹn giao trả."
    >
      <Gate>
        <List />
      </Gate>
    </Page>
  );
}
function List() {
  const [rows, setRows] = useState<Notice[]>([]);
  const a = useAction();
  async function load() {
    setRows(
      unwrap(
        await supabase
          .from("notifications")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(100),
      ),
    );
  }
  useFocusEffect(
    useCallback(() => {
      a.run(load);
    }, []),
  );
  useEffect(() => {
    const c = supabase
      .channel("notifications")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications" },
        () => {
          load().catch(() => {});
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(c);
    };
  }, []);
  return (
    <>
      <ErrorText error={a.error} />
      <Button
        title="Làm mới"
        icon="bell"
        secondary
        disabled={a.busy}
        onPress={() => a.run(load)}
      />
      {!rows.length && (
        <Card>
          <EmptyState
            icon="bell"
            title="Bạn chưa có thông báo mới"
            description="Khi có cập nhật về đồ vật hoặc yêu cầu của bạn, thông báo sẽ xuất hiện tại đây."
          />
        </Card>
      )}
      {rows.map((n) => (
        <Card key={n.id}>
          <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
            {n.is_read ? "" : "● "}
            {n.title}
          </Text>
          <Text style={styles.muted}>
            {new Date(n.created_at).toLocaleString("vi-VN")}
          </Text>
          <Button
            title="Xem cập nhật"
            secondary
            onPress={() =>
              a.run(async () => {
                await rpc("mark_notification", { p_id: n.id });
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
                else await load();
              })
            }
          />
        </Card>
      ))}
    </>
  );
}
