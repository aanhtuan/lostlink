import { Text } from "react-native";
import { rpc } from "./client";
import { Button, Card, ErrorText, styles, useAction } from "./ui";

export function Handover({
  claimId,
  claimStatus,
  owner,
  accepted,
  onChange,
}: {
  claimId: string;
  claimStatus: string;
  owner: boolean;
  accepted: boolean;
  onChange: () => Promise<void>;
}) {
  const a = useAction();
  if (!["approved", "completed", "disputed"].includes(claimStatus)) return null;
  const ready = accepted && claimStatus === "approved";
  return (
    <Card>
      <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
        Bàn giao đồ
      </Text>
      {claimStatus === "completed" ? (
        <Text style={styles.text}>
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
          <Text style={styles.text}>
            Sau khi giao đồ, bấm xác nhận để hoàn tất ngay. Người nhận sẽ được
            thông báo và có thể báo cáo nếu chưa nhận được đồ.
          </Text>
          <Button
            title="Xác nhận đã giao đồ"
            disabled={a.busy}
            onPress={() =>
              a.run(async () => {
                await rpc("complete_handover", { p_claim_id: claimId });
                await onChange();
              })
            }
          />
        </>
      ) : (
        <Text style={styles.text}>
          Người giao sẽ xác nhận sau khi đưa đồ. Hệ thống hoàn tất giao trả ngay
          khi họ xác nhận và gửi thông báo cho bạn. Nếu chưa nhận được đồ, hãy
          báo cáo bên dưới.
        </Text>
      )}
      <ErrorText error={a.error} />
    </Card>
  );
}
