import { Text, View } from "react-native";
import { rpc } from "./client";
import { space, useTheme } from "./theme";
import { Button, Card, ErrorText, useAction, useI18n, useStyles } from "./ui";

export function Handover({
  claimId,
  claimStatus,
  holder,
  accepted,
  recipientName,
  embedded = false,
  onChange,
}: {
  claimId: string;
  claimStatus: string;
  holder: boolean;
  accepted: boolean;
  recipientName?: string;
  embedded?: boolean;
  onChange: () => Promise<void>;
}) {
  const { colors } = useTheme();
  const { tr } = useI18n();
  const s = useStyles();
  const a = useAction();
  if (!["approved", "completed", "disputed"].includes(claimStatus)) return null;
  const ready = accepted && claimStatus === "approved";

  const content = (
    <View style={{ gap: space.sm }}>
      <Text
        accessibilityRole="header"
        aria-level={2}
        style={{
          fontSize: 16,
          lineHeight: 22,
          fontWeight: "700",
          color: colors.ink,
        }}
      >
        {ready && holder
          ? tr("Khi bạn đã giao đồ tận tay", "Once you hand over the item")
          : tr("Bàn giao đồ", "Item Handover")}
      </Text>
      {claimStatus === "completed" ? (
        <Text style={s.muted}>
          {tr(
            "Giao trả đã hoàn tất. Nếu chưa nhận được đồ hoặc có vấn đề, bạn vẫn có thể báo cáo bên dưới để được xem xét.",
            "Handover completed. If you have not received the item or encountered an issue, you can still submit a report below.",
          )}
        </Text>
      ) : !ready ? (
        <Text style={s.muted}>
          {claimStatus === "disputed"
            ? tr(
                "Bàn giao đang dừng để xem xét báo cáo.",
                "Handover is paused while the report is under review.",
              )
            : tr(
                "Hai bên cần đồng ý lịch hẹn trước khi người giao xác nhận đã giao đồ.",
                "Both parties must accept an appointment before the holder can confirm handover.",
              )}
        </Text>
      ) : holder ? (
        <>
          <Text style={s.muted}>
            {tr(
              `Xác nhận để hoàn tất ngay. ${recipientName || "Người nhận"} sẽ nhận được thông báo và có thể báo cáo nếu chưa nhận được đồ.`,
              `Confirm to complete immediately. ${recipientName || "The recipient"} will be notified and can report if they have not received the item.`,
            )}
          </Text>
          <View style={{ marginTop: space.xs }}>
            <Button
              title={tr("Xác nhận đã giao đồ", "Confirm item handed over")}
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
        <Text style={s.muted}>
          {tr(
            "Người giao sẽ xác nhận sau khi đưa đồ. Hệ thống hoàn tất giao trả ngay khi họ xác nhận và gửi thông báo cho bạn. Nếu chưa nhận được đồ, hãy báo cáo bên dưới.",
            "The holder will confirm after handing over the item. The return completes immediately upon confirmation and notifies you. Report below if you did not receive it.",
          )}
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
