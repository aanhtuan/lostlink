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
  Pagination,
  styles,
  useAction,
} from "../src/ui";

const PAGE_SIZE = 15;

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
      .channel("notifications")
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
      <Button
        title="Làm mới"
        icon="bell"
        secondary
        disabled={a.busy}
        onPress={() => a.run(() => load(page))}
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
                else await load(page);
              })
            }
          />
        </Card>
      ))}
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
