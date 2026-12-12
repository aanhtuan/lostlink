import { Text, View } from "react-native";
import { rpc } from "./client";
import { colors, space } from "./theme";
import { Button, Card, ErrorText, styles, useAction } from "./ui";

export function Handover({
  claimId,
  claimStatus,
  owner,
  accepted,
  recipientName,
  embedded = false,
  onChange,
}: {
  claimId: string;
  claimStatus: string;
  owner: boolean;
  accepted: boolean;
  recipientName?: string;
  embedded?: boolean;
  onChange: () => Promise<void>;
}) {
  const a = useAction();
  if (!["approved", "completed", "disputed"].includes(claimStatus)) return null;
  const ready = accepted && claimStatus === "approved";

  const content = (
    <View style={{ gap: space.sm }}>
      <Text
        accessibilityRole="header"
        aria-level={2}
        style={{ fontSize: 16, lineHeight: 22, fontWeight: "700", color: colors.ink }}
      >
        {ready && owner ? "Khi bạn đã giao đồ tận tay" : "Bàn giao đồ"}
      </Text>
      {claimStatus === "completed" ? (
        <Text style={styles.muted}>
          Giao trả đã hoàn tất. Nếu chưa nhận được đồ hoặc có vấn đề, bạn vẫn có
          thể báo cáo bên dưới để được xem xét.
        </Text>
      ) : !ready ? (
        <Text style={styles.muted}>
          {claimStatus === "disputed"
            ? "Bàn giao đang dừng để xem xét báo cáo."
            : "Hai bên cần đồng ý lịch hẹn trước khi người giao xác nhận đã giao đồ."}
        </Text>
      ) : owner ? (
        <>
          <Text style={styles.muted}>
            Xác nhận để hoàn tất ngay.{" "}
            {recipientName || "Người nhận"} sẽ nhận được thông báo và có thể báo
            cáo nếu chưa nhận được đồ.
          </Text>
          <View style={{ marginTop: space.xs }}>
            <Button
              title="Xác nhận đã giao đồ"
              icon="check"
              fullWidth
              disabled={a.busy}
              onPress={() =>
                a.run(async () => {
                  await rpc("complete_handover", { p_claim_id: claimId });
                  await onChange();
                })
              }
            />
          </View>
        </>
      ) : (
        <Text style={styles.muted}>
          Người giao sẽ xác nhận sau khi đưa đồ. Hệ thống hoàn tất giao trả ngay
          khi họ xác nhận và gửi thông báo cho bạn. Nếu chưa nhận được đồ, hãy
          báo cáo bên dưới.
        </Text>
      )}
      <ErrorText error={a.error} />
    </View>
  );

  if (embedded) {
    return (
      <View
        style={{
          borderTopWidth: 1,
          borderTopColor: colors.line,
          paddingTop: space.lg,
          marginTop: space.xs,
        }}
      >
        {content}
      </View>
    );
  }
  return <Card>{content}</Card>;
}

