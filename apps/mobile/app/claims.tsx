import { useCallback, useState } from "react";
import { Text } from "react-native";
import { Link, useFocusEffect } from "expo-router";
import { supabase, unwrap, states, type Claim } from "../src/client";
import {
  Card,
  EmptyState,
  ErrorText,
  Gate,
  Page,
  styles,
  useAction,
} from "../src/ui";
export default function Claims() {
  return (
    <Page
      title="Yêu cầu và giao trả"
      subtitle="Theo dõi yêu cầu nhận đồ, trao đổi và các lịch hẹn của bạn."
    >
      <Gate>
        <List />
      </Gate>
    </Page>
  );
}
function List() {
  const [rows, setRows] = useState<Claim[]>([]);
  const a = useAction();
  useFocusEffect(
    useCallback(() => {
      a.run(async () =>
        setRows(
          unwrap(
            await supabase
              .from("claims")
              .select("*")
              .order("created_at", { ascending: false }),
          ),
        ),
      );
    }, []),
  );
  return (
    <>
      <ErrorText error={a.error} />
      {!rows.length && (
        <Card>
          <EmptyState
            icon="handshake"
            title="Chưa có yêu cầu nhận đồ"
            description="Các yêu cầu bạn gửi hoặc nhận sẽ xuất hiện tại đây."
          />
        </Card>
      )}
      {rows.map((c) => (
        <Card key={c.id}>
          <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
            {states[c.status]}
          </Text>
          <Link
            href={{ pathname: "/claim/[id]", params: { id: c.id } }}
            style={styles.text}
          >
            Mở yêu cầu {c.id.slice(0, 8)} →
          </Link>
        </Card>
      ))}
    </>
  );
}
