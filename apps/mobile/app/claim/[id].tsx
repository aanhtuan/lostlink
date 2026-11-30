import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Link, useFocusEffect, useLocalSearchParams } from "expo-router";
import * as Crypto from "expo-crypto";
import {
  supabase,
  unwrap,
  rpc,
  states,
  type Claim,
  type Media,
  type Report,
} from "../../src/client";
import { useSession } from "../../src/session";
import { Icon } from "../../src/icons";
import { colors, radius, space } from "../../src/theme";
import {
  DateTimeFields,
  Button,
  Card,
  ErrorText,
  Field,
  Gate,
  Page,
  PrivatePhoto,
  styles,
  useAction,
} from "../../src/ui";
type Message = {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
};
type Meeting = {
  id: string;
  proposer_id: string;
  place: string;
  scheduled_at: string;
  status: string;
};
type Participant = { id: string; display_name: string };
export default function ClaimScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Page title="Xác minh và giao trả">
      <Gate>
        <Content id={id} />
      </Gate>
    </Page>
  );
}
function Content({ id }: { id: string }) {
  const { session } = useSession();
  const [claim, setClaim] = useState<Claim | null>(null),
    [report, setReport] = useState<Report | null>(null),
    [evidence, setEvidence] = useState(""),
    [photos, setPhotos] = useState<Media[]>([]),
    [messages, setMessages] = useState<Message[]>([]),
    [meeting, setMeeting] = useState<Meeting | null>(null),
    [confirmations, setConfirmations] = useState<string[]>([]),
    [body, setBody] = useState(""),
    [place, setPlace] = useState(""),
    [time, setTime] = useState(""),
    [reason, setReason] = useState("");
  const [participantNames, setParticipantNames] = useState<
    Record<string, string>
  >({});
  const [meetingFormOpen, setMeetingFormOpen] = useState(false);
  const requestId = useRef(Crypto.randomUUID());
  const meetingRequestId = useRef(Crypto.randomUUID());
  const a = useAction();
  async function load() {
    const c = unwrap(
      await supabase.from("claims").select("*").eq("id", id).single(),
    ) as Claim;
    setClaim(c);
    setReport(
      unwrap(
        await supabase
          .from("reports")
          .select("*")
          .eq("id", c.report_id)
          .single(),
      ),
    );
    const e = unwrap(
      await supabase
        .from("claim_evidence")
        .select("*")
        .eq("claim_id", id)
        .maybeSingle(),
    ) as { evidence: string } | null;
    setEvidence(e?.evidence || "");
    setPhotos(
      unwrap(await supabase.from("media").select("*").eq("claim_id", id)),
    );
    const participants = await rpc<Participant[]>("claim_participants", {
      p_claim_id: id,
    });
    setParticipantNames(
      Object.fromEntries(participants.map((p) => [p.id, p.display_name])),
    );
    setMessages(
      unwrap(
        await supabase
          .from("messages")
          .select("*")
          .eq("claim_id", id)
          .order("created_at", { ascending: true }),
      ),
    );
    setMeeting(
      unwrap(
        await supabase
          .from("meetings")
          .select("*")
          .eq("claim_id", id)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ),
    );
    setConfirmations(
      unwrap(
        await supabase
          .from("return_confirmations")
          .select("user_id")
          .eq("claim_id", id),
      ).map((r) => r.user_id),
    );
  }
  useFocusEffect(
    useCallback(() => {
      a.run(load);
    }, [id]),
  );
  useEffect(() => {
    const channel = supabase
      .channel(`claim-${id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "messages",
          filter: `claim_id=eq.${id}`,
        },
        () => {
          load().catch(() => {});
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "claims",
          filter: `id=eq.${id}`,
        },
        () => {
          load().catch(() => {});
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "meetings",
          filter: `claim_id=eq.${id}`,
        },
        () => {
          load().catch(() => {});
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [id]);
  async function change(name: string, args: Record<string, unknown>) {
    await rpc(name, args);
    await load();
  }
  if (!claim || !report)
    return (
      <Card>
        <ErrorText error={a.error} />
        <Text style={styles.text}>Đang tải yêu cầu…</Text>
      </Card>
    );
  const owner = report.owner_id === session!.user.id,
    approved = claim.status === "approved";
  const otherId = owner ? claim.claimant_id : report.owner_id;
  const nameOf = (userId: string) => participantNames[userId] || "Người dùng";
  const activeMeeting =
    meeting?.status === "proposed" || meeting?.status === "accepted";
  function openMeetingForm() {
    setPlace(meeting?.place || "");
    setTime(meeting?.scheduled_at || "");
    setMeetingFormOpen(true);
  }
  return (
    <>
      <Card>
        <Link
          href={{ pathname: "/report/[id]", params: { id: report.id } }}
          style={styles.h2}
        >
          {report.title} →
        </Link>
        <Text style={styles.pill}>{states[claim.status]}</Text>
        <Button
          title="Làm mới trạng thái"
          secondary
          disabled={a.busy}
          onPress={() => a.run(load)}
        />
        <ErrorText error={a.error} />
      </Card>
      {Boolean(evidence) && (
        <Card>
          <Text accessibilityRole="header" style={styles.h2}>
            Bằng chứng riêng
          </Text>
          <Text style={styles.text}>{evidence}</Text>
          <View style={styles.row}>
            {photos.map((p) => (
              <PrivatePhoto id={p.id} key={p.id} />
            ))}
          </View>
          <Text style={styles.muted}>
            Không đưa bằng chứng này vào tin công khai.
          </Text>
        </Card>
      )}
      {owner && claim.status === "pending" && (
        <Card>
          <Text style={styles.text}>
            Kiểm tra bằng chứng trước khi đồng ý. Mỗi tin chỉ có một yêu cầu
            được chấp thuận.
          </Text>
          <View style={styles.row}>
            <Button
              title="Chấp thuận"
              disabled={a.busy}
              onPress={() =>
                a.run(() =>
                  change("decide_claim", { p_claim_id: id, p_approve: true }),
                )
              }
            />
            <Button
              title="Từ chối"
              secondary
              disabled={a.busy}
              onPress={() =>
                a.run(() =>
                  change("decide_claim", { p_claim_id: id, p_approve: false }),
                )
              }
            />
          </View>
        </Card>
      )}
      {!owner && ["pending", "approved"].includes(claim.status) && (
        <Button
          title="Rút yêu cầu nhận đồ"
          secondary
          disabled={a.busy}
          onPress={() =>
            a.run(() => change("withdraw_claim", { p_claim_id: id }))
          }
        />
      )}
      <Card>
        <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
          Trò chuyện
        </Text>
        {participantNames[otherId] && (
          <Text style={styles.muted}>Trò chuyện với {nameOf(otherId)}</Text>
        )}
        {!approved && (
          <Text style={styles.muted}>
            Chat mở khi yêu cầu được chấp thuận. Lịch sử chỉ hiển thị cho hai
            bên.
          </Text>
        )}
        {approved && !messages.length && (
          <Text style={styles.muted}>
            Trao đổi tại đây và đề xuất lịch nhận đồ khi hai bạn đã thống nhất.
          </Text>
        )}
        {messages.map((m) => (
          <View
            key={m.id}
            style={[
              chatStyles.message,
              m.sender_id === session!.user.id && chatStyles.ownMessage,
            ]}
          >
            <Text style={chatStyles.sender}>
              {nameOf(m.sender_id)}
              {m.sender_id === session!.user.id ? " (bạn)" : ""}
            </Text>
            <Text style={styles.text}>{m.body}</Text>
            <Text style={styles.muted}>
              {new Date(m.created_at).toLocaleString("vi-VN")}
            </Text>
          </View>
        ))}
        {meeting && (
          <View style={chatStyles.meeting} testID="meeting-card">
            <View style={styles.row}>
              <Icon name="calendar" color={colors.green} />
              <Text
                accessibilityRole="header"
                aria-level={3}
                style={chatStyles.sender}
              >
                Lịch hẹn nhận đồ
              </Text>
              <Text style={styles.pill}>{states[meeting.status]}</Text>
            </View>
            <Text style={styles.muted}>
              {nameOf(meeting.proposer_id)} đề xuất
            </Text>
            <Text style={styles.text}>{meeting.place}</Text>
            <Text style={styles.text}>
              {new Date(meeting.scheduled_at).toLocaleString("vi-VN")}
            </Text>
            {approved && activeMeeting && (
              <>
                {meeting.status === "proposed" && (
                  <Text style={styles.muted}>
                    {meeting.proposer_id === session!.user.id
                      ? `Đang chờ ${nameOf(otherId)} đồng ý lịch hẹn.`
                      : `${nameOf(meeting.proposer_id)} đang chờ bạn đồng ý lịch hẹn.`}
                  </Text>
                )}
                <View style={styles.row}>
                  {meeting.status === "proposed" &&
                    meeting.proposer_id !== session!.user.id && (
                      <Button
                        title="Đồng ý lịch hẹn"
                        disabled={a.busy}
                        onPress={() =>
                          a.run(() =>
                            change("answer_meeting", {
                              p_meeting_id: meeting.id,
                              p_accept: true,
                            }),
                          )
                        }
                      />
                    )}
                  <Button
                    title="Đề xuất lại lịch hẹn"
                    secondary
                    disabled={a.busy || meetingFormOpen}
                    onPress={openMeetingForm}
                  />
                  <Button
                    title="Hủy lịch hẹn"
                    secondary
                    disabled={a.busy}
                    onPress={() =>
                      a.run(() =>
                        change("answer_meeting", {
                          p_meeting_id: meeting.id,
                          p_accept: false,
                        }),
                      )
                    }
                  />
                </View>
              </>
            )}
          </View>
        )}
        {approved && (
          <>
            <Field
              label="Tin nhắn"
              maxLength={2000}
              value={body}
              onChangeText={setBody}
              multiline
            />
            <View style={styles.row}>
              <Button
                title="Gửi tin nhắn"
                disabled={a.busy || !body.trim()}
                onPress={() =>
                  a.run(async () => {
                    await rpc("send_message", {
                      p_claim_id: id,
                      p_body: body,
                      p_request_id: requestId.current,
                    });
                    requestId.current = Crypto.randomUUID();
                    setBody("");
                    await load();
                  })
                }
              />
              {!activeMeeting && !meetingFormOpen && (
                <Button
                  title="Đề xuất lịch nhận đồ"
                  icon="calendar"
                  secondary
                  disabled={a.busy}
                  onPress={openMeetingForm}
                />
              )}
            </View>
            {meetingFormOpen && (
              <View style={chatStyles.meeting} testID="meeting-form">
                <Text
                  accessibilityRole="header"
                  aria-level={3}
                  style={chatStyles.sender}
                >
                  Đề xuất lịch nhận đồ
                </Text>
                <Text style={styles.muted}>
                  Chọn nơi công cộng thuận tiện. {nameOf(otherId)} sẽ nhận được
                  đề xuất ngay trong cuộc trò chuyện.
                </Text>
                {activeMeeting && (
                  <Text style={styles.muted}>
                    Gửi lịch mới sẽ thay thế lịch hiện tại và xóa xác nhận giao
                    trả trước đó.
                  </Text>
                )}
                <Field
                  label="Địa điểm hẹn"
                  maxLength={200}
                  value={place}
                  onChangeText={setPlace}
                />
                <DateTimeFields
                  label="Lịch hẹn"
                  value={time}
                  onChange={setTime}
                />
                <ErrorText error={a.error} />
                <View style={styles.row}>
                  <Button
                    title="Gửi đề xuất lịch hẹn"
                    icon="calendar"
                    disabled={a.busy || place.trim().length < 3 || !time}
                    onPress={() =>
                      a.run(async () => {
                        const d = new Date(time);
                        if (!Number.isFinite(d.getTime()))
                          throw new Error("Thời gian không hợp lệ");
                        await change("propose_meeting", {
                          p_claim_id: id,
                          p_place: place,
                          p_scheduled_at: d.toISOString(),
                          p_request_id: meetingRequestId.current,
                        });
                        meetingRequestId.current = Crypto.randomUUID();
                        setPlace("");
                        setTime("");
                        setMeetingFormOpen(false);
                      })
                    }
                  />
                  <Button
                    title="Đóng biểu mẫu"
                    secondary
                    disabled={a.busy}
                    onPress={() => setMeetingFormOpen(false)}
                  />
                </View>
              </View>
            )}
          </>
        )}
      </Card>
      {approved && (
        <>
          <Card>
            <Text accessibilityRole="header" style={styles.h2}>
              Xác nhận giao trả
            </Text>
            <Text style={styles.text}>
              {confirmations.length}/2 bên đã xác nhận. Chỉ bấm sau khi thực sự
              giao / nhận đồ.
            </Text>
            <Button
              title={
                confirmations.includes(session!.user.id)
                  ? `Bạn đã xác nhận, đang chờ ${nameOf(otherId)}`
                  : "Tôi đã giao / nhận đồ"
              }
              disabled={
                a.busy ||
                meeting?.status !== "accepted" ||
                confirmations.includes(session!.user.id)
              }
              onPress={() =>
                a.run(() => change("confirm_return", { p_claim_id: id }))
              }
            />
          </Card>
          <Card>
            <Text accessibilityRole="header" style={styles.h2}>
              Cần quản trị viên hỗ trợ?
            </Text>
            <Field
              label="Nội dung tranh chấp"
              value={reason}
              onChangeText={setReason}
              multiline
              maxLength={2000}
            />
            <Button
              title="Mở tranh chấp và dừng hoàn tất"
              secondary
              disabled={a.busy || reason.trim().length < 10}
              onPress={() =>
                a.run(() =>
                  change("dispute_claim", { p_claim_id: id, p_reason: reason }),
                )
              }
            />
          </Card>
        </>
      )}
      {claim.status === "disputed" && (
        <Card>
          <Text style={styles.text}>
            Giao trả đang tạm dừng để quản trị viên xem xét. Không thể hoàn tất
            trong thời gian này.
          </Text>
        </Card>
      )}
      {claim.status === "completed" && (
        <Card>
          <Text accessibilityRole="header" style={styles.h2}>
            Đồ vật đã trở về ✓
          </Text>
          <Text style={styles.text}>
            Cả hai bên đã xác nhận độc lập. Cảm ơn bạn đã kết nối qua LostLink.
          </Text>
        </Card>
      )}
    </>
  );
}

const chatStyles = StyleSheet.create({
  message: {
    maxWidth: "92%",
    alignSelf: "flex-start",
    backgroundColor: colors.bg,
    padding: space.md,
    borderRadius: radius.control,
    gap: space.xs,
  },
  ownMessage: {
    alignSelf: "flex-end",
    backgroundColor: colors.greenSoft,
  },
  sender: {
    ...styles.text,
    fontWeight: "600",
  },
  meeting: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.control,
    backgroundColor: colors.bg,
    padding: space.lg,
    gap: space.md,
  },
});
