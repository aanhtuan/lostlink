import { useCallback, useEffect, useRef, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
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
import { AccountAccountability } from "../../src/Accountability";
import { Handover } from "../../src/Handover";
import { Icon, type IconName } from "../../src/icons";
import { verificationHints } from "../../src/privacy";
import { breakpoints, colors, radius, space } from "../../src/theme";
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

function formatMeetingHeadline(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const hhmm = d.toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return sameDay
    ? `Hôm nay, ${hhmm}`
    : `${d.toLocaleDateString("vi-VN")}, ${hhmm}`;
}

function formatMessageTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "ND";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function ClaimScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Page title="" wide>
      <Gate>
        <Content id={id} />
      </Gate>
    </Page>
  );
}

function Content({ id }: { id: string }) {
  const { session } = useSession();
  const { width } = useWindowDimensions();
  const isDesktop = width >= breakpoints.desktop;

  const [claim, setClaim] = useState<Claim | null>(null),
    [report, setReport] = useState<Report | null>(null),
    [reportThumbId, setReportThumbId] = useState<string | null>(null),
    [evidence, setEvidence] = useState(""),
    [photos, setPhotos] = useState<Media[]>([]),
    [messages, setMessages] = useState<Message[]>([]),
    [meeting, setMeeting] = useState<Meeting | null>(null),
    [body, setBody] = useState(""),
    [place, setPlace] = useState(""),
    [time, setTime] = useState(""),
    [reason, setReason] = useState("");
  const [participantNames, setParticipantNames] = useState<
    Record<string, string>
  >({});
  const [meetingFormOpen, setMeetingFormOpen] = useState(false);
  const [caseRefresh, setCaseRefresh] = useState(0);
  const requestId = useRef(Crypto.randomUUID());
  const meetingRequestId = useRef(Crypto.randomUUID());
  const a = useAction();

  async function load() {
    const c = unwrap(
      await supabase.from("claims").select("*").eq("id", id).single(),
    ) as Claim;
    setClaim(c);
    const r = unwrap(
      await supabase
        .from("reports")
        .select("*")
        .eq("id", c.report_id)
        .single(),
    ) as Report;
    setReport(r);

    const { data: rMedia } = await supabase
      .from("media")
      .select("id")
      .eq("report_id", c.report_id)
      .order("created_at", { ascending: true })
      .limit(1);
    setReportThumbId(rMedia?.[0]?.id ?? null);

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
      .subscribe((status) => {
        // Catch updates made between the initial fetch and Realtime becoming ready.
        if (status === "SUBSCRIBED") void load().catch(() => {});
      });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [id]);

  async function change(name: string, args: Record<string, unknown>) {
    await rpc(name, args);
    await load();
    setCaseRefresh((value) => value + 1);
  }

  async function sendMessage() {
    if (!body.trim()) return;
    await rpc("send_message", {
      p_claim_id: id,
      p_body: body,
      p_request_id: requestId.current,
    });
    requestId.current = Crypto.randomUUID();
    setBody("");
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
  const otherName = nameOf(otherId);
  const activeMeeting =
    meeting?.status === "proposed" || meeting?.status === "accepted";
  const categoryIcon: IconName =
    report.category in { electronics: 1, documents: 1, keys: 1, bags: 1, pets: 1 }
      ? (report.category as IconName)
      : "package";

  function openMeetingForm() {
    setPlace(meeting?.place || "");
    setTime(meeting?.scheduled_at || "");
    setMeetingFormOpen(true);
  }

  const pendingDecisionBlock = owner && claim.status === "pending" && (
    <Card>
      <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
        Xét duyệt yêu cầu
      </Text>
      <Text style={styles.muted}>
        Kiểm tra bằng chứng riêng trước khi đồng ý. Mỗi tin chỉ có một yêu cầu
        được chấp thuận.
      </Text>
      <View
        style={{
          backgroundColor: colors.surface,
          borderRadius: radius.control,
          padding: space.md,
          gap: 4,
        }}
      >
        <Text style={styles.label}>Gợi ý đối chiếu trước khi duyệt</Text>
        {verificationHints(report.category).map((h) => (
          <Text key={h.label} style={styles.muted}>
            • {h.label}
          </Text>
        ))}
      </View>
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
  );

  const chatPanel = (
    <View style={chatStyles.shell}>
      {/* Top Conversation Header */}
      <View style={chatStyles.topBar}>
        <View style={chatStyles.peerRow}>
          <View style={chatStyles.avatar}>
            <Text style={chatStyles.avatarText}>{initialsOf(otherName)}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text
              accessibilityRole="header"
              aria-level={1}
              style={chatStyles.peerName}
              numberOfLines={1}
            >
              {otherName}
            </Text>
            <View style={chatStyles.peerSubRow}>
              <View
                style={[
                  chatStyles.statusDot,
                  {
                    backgroundColor:
                      claim.status === "disputed"
                        ? colors.amberDot
                        : colors.green,
                  },
                ]}
              />
              <Text style={chatStyles.peerSub} numberOfLines={1}>
                {owner ? "Người yêu cầu" : "Người đăng tin"} ·{" "}
                {states[claim.status] || claim.status}
              </Text>
            </View>
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Làm mới trạng thái"
          disabled={a.busy}
          onPress={() =>
            a.run(async () => {
              await load();
              setCaseRefresh((value) => value + 1);
            })
          }
          style={({ pressed }) => [
            chatStyles.refreshBtn,
            pressed && { backgroundColor: colors.surfaceHover },
          ]}
        >
          <Icon name="refresh" size={16} color={colors.muted} />
          {isDesktop && <Text style={chatStyles.refreshText}>Làm mới</Text>}
        </Pressable>
      </View>

      {/* Linked Report Strip */}
      <Link
        href={{ pathname: "/report/[id]", params: { id: report.id } }}
        asChild
      >
        <Pressable accessibilityRole="link">
          {({ pressed }) => (
            <View
              style={[
                chatStyles.reportStrip,
                pressed && { backgroundColor: colors.surface },
              ]}
            >
              {reportThumbId ? (
                <PrivatePhoto
                  id={reportThumbId}
                  style={chatStyles.reportThumb}
                  label={`Ảnh bài đăng: ${report.title}`}
                  fallback={
                    <View style={chatStyles.reportThumbFallback}>
                      <Icon name={categoryIcon} size={20} color={colors.green} />
                    </View>
                  }
                />
              ) : (
                <View style={chatStyles.reportThumbFallback}>
                  <Icon name={categoryIcon} size={20} color={colors.green} />
                </View>
              )}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={chatStyles.reportTitle} numberOfLines={1}>
                  {report.title}
                </Text>
                <Text style={chatStyles.reportSub} numberOfLines={1}>
                  {claim.status === "approved"
                    ? "Yêu cầu nhận đồ đã được duyệt"
                    : `Trạng thái: ${states[claim.status] || claim.status}`}
                </Text>
              </View>
              <Icon name="chevronRight" size={18} color={colors.muted} />
            </View>
          )}
        </Pressable>
      </Link>

      {/* Conversation Canvas */}
      <View style={chatStyles.canvas}>
        <ErrorText error={a.error} />

        {/* Meeting Card */}
        {meeting && (
          <View style={chatStyles.meetingCard} testID="meeting-card">
            <View style={chatStyles.meetingTopRow}>
              <Icon
                name={meeting.status === "accepted" ? "checkCircle" : "calendar"}
                size={16}
                color={colors.green}
              />
              <Text
                accessibilityRole="header"
                aria-level={3}
                style={chatStyles.meetingKicker}
              >
                {meeting.status === "accepted"
                  ? "Lịch hẹn đã xác nhận"
                  : `Lịch hẹn nhận đồ · ${states[meeting.status]}`}
              </Text>
            </View>
            <Text style={chatStyles.meetingTime}>
              {formatMeetingHeadline(meeting.scheduled_at)}
            </Text>
            <View style={chatStyles.meetingPlaceRow}>
              <Icon name="pin" size={15} color={colors.muted} />
              <Text style={[styles.muted, { flex: 1 }]}>
                {meeting.place} · {nameOf(meeting.proposer_id)} đề xuất
              </Text>
            </View>
            {approved && activeMeeting && (
              <View style={chatStyles.meetingFooter}>
                {meeting.status === "proposed" && (
                  <Text style={styles.muted}>
                    {meeting.proposer_id === session!.user.id
                      ? `Đang chờ ${otherName} đồng ý lịch hẹn.`
                      : `${nameOf(meeting.proposer_id)} đang chờ bạn đồng ý lịch hẹn.`}
                  </Text>
                )}
                <View style={[styles.row, { gap: space.sm }]}>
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
              </View>
            )}
          </View>
        )}

        {/* Messages */}
        {!approved && !messages.length && (
          <View style={chatStyles.systemNotice}>
            <Text style={[styles.muted, { textAlign: "center" }]}>
              Chat mở khi yêu cầu được chấp thuận. Lịch sử chỉ hiển thị cho hai
              bên.
            </Text>
          </View>
        )}

        {approved && !messages.length && (
          <View style={chatStyles.systemNotice}>
            <Text style={[styles.muted, { textAlign: "center" }]}>
              Trao đổi tại đây và bấm nút lịch (+) bên dưới để đề xuất hẹn gặp
              nhận đồ.
            </Text>
          </View>
        )}

        <View style={{ gap: 12 }}>
          {messages.map((m) => {
            const isOwn = m.sender_id === session!.user.id;
            return (
              <View
                key={m.id}
                style={[
                  chatStyles.bubble,
                  isOwn ? chatStyles.ownBubble : chatStyles.otherBubble,
                ]}
              >
                <Text
                  style={[
                    chatStyles.senderLabel,
                    isOwn && { color: "rgba(255, 255, 255, 0.8)" },
                  ]}
                >
                  {nameOf(m.sender_id)}
                  {isOwn ? " (bạn)" : ""}
                </Text>
                <Text
                  style={[
                    chatStyles.bubbleBody,
                    isOwn && { color: colors.card },
                  ]}
                >
                  {m.body}
                </Text>
                <Text
                  style={[
                    chatStyles.bubbleTime,
                    isOwn && { color: "rgba(255, 255, 255, 0.78)" },
                  ]}
                >
                  {formatMessageTime(m.created_at)}
                </Text>
              </View>
            );
          })}
        </View>

        {/* Inline Meeting Form */}
        {approved && meetingFormOpen && (
          <View style={chatStyles.meetingCard} testID="meeting-form">
            <Text
              accessibilityRole="header"
              aria-level={3}
              style={{ fontSize: 16, fontWeight: "700", color: colors.ink }}
            >
              Đề xuất lịch nhận đồ
            </Text>
            <Text style={styles.muted}>
              Chọn nơi công cộng thuận tiện. {otherName} sẽ nhận được đề xuất
              ngay trong cuộc trò chuyện.
            </Text>
            {activeMeeting && (
              <Text style={styles.muted}>
                Gửi lịch mới sẽ thay thế lịch hiện tại. Hai bên cần đồng ý lịch
                mới trước khi bàn giao.
              </Text>
            )}
            <Field
              label="Địa điểm hẹn"
              maxLength={200}
              value={place}
              onChangeText={setPlace}
            />
            <DateTimeFields label="Lịch hẹn" value={time} onChange={setTime} />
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

        {/* Handover Action Block embedded in conversation */}
        <Handover
          key={`${id}:${meeting?.id}:${meeting?.status}:${claim.status}`}
          claimId={id}
          claimStatus={claim.status}
          owner={owner}
          accepted={meeting?.status === "accepted"}
          recipientName={otherName}
          embedded
          onChange={load}
        />
      </View>

      {/* Bottom Pill Composer Bar */}
      {approved && (
        <View style={chatStyles.composerBar}>
          {!meetingFormOpen && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đề xuất lịch nhận đồ"
              disabled={a.busy}
              onPress={openMeetingForm}
              style={({ pressed }) => [
                chatStyles.composerPlus,
                pressed && { backgroundColor: colors.surfaceHover },
              ]}
            >
              <Icon
                name={activeMeeting ? "calendar" : "plus"}
                size={20}
                color={colors.ink}
              />
            </Pressable>
          )}
          <TextInput
            accessibilityLabel="Tin nhắn"
            placeholder={`Nhắn cho ${otherName}…`}
            placeholderTextColor={colors.placeholder}
            selectionColor={colors.green}
            value={body}
            onChangeText={setBody}
            maxLength={2000}
            multiline
            style={chatStyles.composerInput}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Gửi tin nhắn"
            disabled={a.busy || !body.trim()}
            onPress={() => a.run(sendMessage)}
            style={({ pressed }) => [
              chatStyles.sendBtn,
              (a.busy || !body.trim()) && { opacity: 0.45 },
              pressed && { backgroundColor: colors.greenHover },
            ]}
          >
            <Icon name="send" size={18} color={colors.card} />
          </Pressable>
        </View>
      )}
    </View>
  );

  const sidePanel = (
    <View style={{ gap: space.lg }}>
      {isDesktop && pendingDecisionBlock}

      {Boolean(evidence) && (
        <Card>
          <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
            Bằng chứng riêng
          </Text>
          <Text style={styles.text}>{evidence}</Text>
          {Boolean(photos.length) && (
            <View style={styles.row}>
              {photos.map((p) => (
                <PrivatePhoto id={p.id} key={p.id} />
              ))}
            </View>
          )}
          <Text style={styles.muted}>
            Không đưa bằng chứng này vào tin công khai.
          </Text>
        </Card>
      )}

      {!owner && ["pending", "approved"].includes(claim.status) && (
        <Button
          title="Rút yêu cầu nhận đồ"
          secondary
          fullWidth
          disabled={a.busy}
          onPress={() =>
            a.run(() => change("withdraw_claim", { p_claim_id: id }))
          }
        />
      )}

      {["approved", "completed"].includes(claim.status) && (
        <Card>
          <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
            Báo cáo vấn đề bàn giao
          </Text>
          <Field
            label="Nội dung tranh chấp"
            value={reason}
            onChangeText={setReason}
            multiline
            maxLength={2000}
          />
          <Button
            title={
              owner
                ? "Báo cáo vấn đề giao trả"
                : "Tôi chưa nhận được đồ / Báo cáo vấn đề"
            }
            secondary
            disabled={a.busy || reason.trim().length < 10}
            onPress={() =>
              a.run(() =>
                change("dispute_claim", { p_claim_id: id, p_reason: reason }),
              )
            }
          />
        </Card>
      )}

      <AccountAccountability
        key={`${id}:${claim.status}:${caseRefresh}`}
        claimId={id}
      />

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
          <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
            Giao trả đã hoàn tất
          </Text>
          <Text style={styles.muted}>
            Lịch sử bàn giao được lưu lại. Nếu chưa nhận được đồ hoặc có vấn đề,
            bạn vẫn có thể báo cáo để được xem xét.
          </Text>
        </Card>
      )}
    </View>
  );

  return (
    <View
      style={[
        chatStyles.layout,
        isDesktop && { flexDirection: "row", alignItems: "flex-start" },
      ]}
    >
      {!isDesktop && pendingDecisionBlock}
      <View style={isDesktop ? { flex: 1.45, minWidth: 0 } : { width: "100%" }}>
        {chatPanel}
      </View>
      <View style={isDesktop ? { width: 380, flexShrink: 0 } : { width: "100%" }}>
        {sidePanel}
      </View>
    </View>
  );
}

const chatStyles = StyleSheet.create({
  layout: {
    width: "100%",
    maxWidth: 1184,
    alignSelf: "center",
    gap: space.xl,
  },
  shell: {
    backgroundColor: colors.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: "hidden",
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    gap: space.sm,
  },
  peerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: "#efe5d8",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#6b5239",
  },
  peerName: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: "700",
    color: colors.ink,
  },
  peerSubRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: radius.pill,
  },
  peerSub: {
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.muted,
    flexShrink: 1,
  },
  refreshBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  refreshText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: colors.muted,
  },
  reportStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 12,
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  reportThumb: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  reportThumbFallback: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  reportTitle: {
    fontSize: 14.5,
    lineHeight: 20,
    fontWeight: "700",
    color: colors.ink,
  },
  reportSub: {
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.muted,
  },
  canvas: {
    backgroundColor: colors.surface,
    padding: 18,
    gap: 16,
    minHeight: 320,
  },
  meetingCard: {
    backgroundColor: colors.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 16,
    gap: 8,
  },
  meetingTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  meetingKicker: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "700",
    color: colors.green,
  },
  meetingTime: {
    fontSize: 21,
    lineHeight: 28,
    fontWeight: "800",
    letterSpacing: -0.4,
    color: colors.ink,
  },
  meetingPlaceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  meetingFooter: {
    marginTop: 6,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    gap: space.sm,
  },
  systemNotice: {
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
  },
  bubble: {
    maxWidth: "82%",
    paddingHorizontal: 15,
    paddingVertical: 11,
    borderRadius: 18,
    gap: 4,
  },
  otherBubble: {
    alignSelf: "flex-start",
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderTopLeftRadius: 6,
  },
  ownBubble: {
    alignSelf: "flex-end",
    backgroundColor: colors.green,
    borderTopRightRadius: 6,
  },
  senderLabel: {
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: "600",
    color: colors.muted,
  },
  bubbleBody: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.ink,
  },
  bubbleTime: {
    fontSize: 11,
    lineHeight: 14,
    color: colors.muted,
    alignSelf: "flex-end",
  },
  composerBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  composerPlus: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  composerInput: {
    flex: 1,
    minHeight: 42,
    maxHeight: 112,
    backgroundColor: colors.surface,
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 14.5,
    lineHeight: 20,
    color: colors.ink,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    backgroundColor: colors.green,
    alignItems: "center",
    justifyContent: "center",
  },
});

