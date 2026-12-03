import { useCallback, useEffect, useState } from "react";
import { Text } from "react-native";
import { rpc, supabase } from "./client";
import { useSession } from "./session";
import { Button, Card, ErrorText, Field, styles, useAction } from "./ui";

type Status = {
  meeting_id: string;
  reported_at: string | null;
  verified_at: string | null;
  blocked_until: string | null;
};
export function Handover({
  claimId,
  claimStatus,
  owner,
  meetingId,
  accepted,
  onChange,
}: {
  claimId: string;
  claimStatus: string;
  owner: boolean;
  meetingId?: string;
  accepted: boolean;
  onChange: () => Promise<void>;
}) {
  const { session } = useSession();
  const [status, setStatus] = useState<Status | null>(null);
  const [issued, setIssued] = useState<{
    code: string;
    expires_at: string;
  } | null>(null);
  const [input, setInput] = useState("");
  const [notice, setNotice] = useState("");
  const a = useAction();
  const load = useCallback(async () => {
    setStatus(
      await rpc<Status | null>("handover_status", { p_claim_id: claimId }),
    );
  }, [claimId]);
  useEffect(() => {
    void rpc<Status | null>("handover_status", { p_claim_id: claimId })
      .then(setStatus)
      .catch(() => {});
    const channel = supabase
      .channel(`handover-${claimId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `recipient=eq.${session?.user.id}`,
        },
        () => {
          void load().catch(() => {});
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [claimId, session?.user.id, load]);
  useEffect(() => {
    if (!issued) return;
    const timer = setTimeout(
      () => setIssued(null),
      Math.max(0, new Date(issued.expires_at).getTime() - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [issued]);
  if (!["approved", "completed", "disputed"].includes(claimStatus)) return null;
  const ready = accepted && claimStatus === "approved";
  const blocked = Boolean(status?.blocked_until);
  return (
    <Card>
      <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
        Bàn giao bằng mã nhận đồ
      </Text>
      <Text style={styles.muted}>
        Chỉ đưa mã sau khi đã cầm đồ và kiểm tra. LostLink không thu tiền đặt
        cọc hay phạt tiền.
      </Text>
      {status?.reported_at && !status.verified_at && (
        <Text accessibilityRole="alert" style={styles.text}>
          Người giao báo đã giao — chưa được xác thực. Nếu chưa nhận được đồ,
          hãy dùng mục báo cáo bên dưới.
        </Text>
      )}
      {claimStatus === "completed" ? (
        <Text style={styles.text}>
          {status?.verified_at
            ? "Đã xác thực bàn giao bằng mã của người nhận."
            : "Giao trả đã hoàn tất theo luồng xác nhận trước đây."}{" "}
          Bạn vẫn có thể báo cáo vấn đề bên dưới.
        </Text>
      ) : !ready ? (
        <Text style={styles.muted}>
          {claimStatus === "disputed"
            ? "Bàn giao đang dừng để xem xét báo cáo."
            : "Hai bên cần đồng ý lịch hẹn trước khi tạo hoặc nhập mã."}
        </Text>
      ) : owner ? (
        <>
          <Field
            label="Mã bàn giao từ người nhận (6 số)"
            value={input}
            onChangeText={setInput}
            keyboardType="number-pad"
            inputMode="numeric"
            maxLength={6}
            autoComplete="off"
          />
          <Button
            title="Xác thực mã và hoàn tất"
            disabled={a.busy || !/^\d{6}$/.test(input)}
            onPress={() =>
              a.run(async () => {
                const result = await rpc<{ ok: boolean; error?: string }>(
                  "verify_handover_code",
                  { p_claim_id: claimId, p_code: input },
                );
                if (!result.ok) {
                  await load();
                  throw new Error(result.error || "Không thể xác thực mã");
                }
                setInput("");
                setNotice("Đã hoàn tất giao trả.");
                await onChange();
                await load();
              })
            }
          />
          <Text style={styles.muted}>
            Chưa có mã? Báo đã giao chỉ gửi thông báo, không tự hoàn tất giao
            trả.
          </Text>
          <Button
            title="Báo đã giao (chưa có mã)"
            secondary
            disabled={a.busy || Boolean(status?.reported_at)}
            onPress={() =>
              a.run(async () => {
                await rpc("report_delivery", { p_claim_id: claimId });
                setNotice(
                  "Đã thông báo cho người nhận. Giao trả vẫn chưa được xác thực.",
                );
                await load();
              })
            }
          />
        </>
      ) : (
        <>
          <Button
            title={issued ? "Tạo mã mới thay mã cũ" : "Tạo mã nhận đồ"}
            disabled={a.busy}
            onPress={() =>
              a.run(async () => {
                setIssued(
                  await rpc<{ code: string; expires_at: string }>(
                    "issue_handover_code",
                    { p_claim_id: claimId },
                  ),
                );
                setNotice("");
                await load();
              })
            }
          />
          {issued && (
            <>
              <Text
                selectable
                testID="handover-code"
                accessibilityLabel={`Mã nhận đồ: ${issued.code}`}
                style={styles.h2}
              >
                {issued.code}
              </Text>
              <Text style={styles.muted}>
                Hết hạn lúc{" "}
                {new Date(issued.expires_at).toLocaleTimeString("vi-VN")}. Mã
                chỉ dùng một lần; tải lại trang cần tạo mã mới.
              </Text>
            </>
          )}
        </>
      )}
      {blocked && (
        <Text style={styles.muted}>
          Đã nhập sai 5 lần. Thử lại sau{" "}
          {new Date(status!.blocked_until!).toLocaleTimeString("vi-VN")}; tạo mã
          mới không bỏ qua thời gian chờ.
        </Text>
      )}
      {Boolean(notice) && (
        <Text accessibilityRole="status" style={styles.text}>
          {notice}
        </Text>
      )}
      <ErrorText error={a.error} />
    </Card>
  );
}
