import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import * as Linking from "expo-linking";
import {
  supabase,
  unwrap,
  rpc,
  claimStatusKey,
  type Claim,
  type Media,
  type Report,
} from "../../src/client";
import { useSession } from "../../src/session";
import { AccountAccountability } from "../../src/Accountability";
import {
  ContactCard,
  ContactForm,
  type ContactProposal,
} from "../../src/ClaimContact";
import { Handover } from "../../src/Handover";
import { ClaimNextStep } from "../../src/ClaimNextStep";
import { Icon, type IconName } from "../../src/icons";
import { verificationHints } from "../../src/privacy";
import { mapsSearchUrl, validMapsUrl } from "../../src/maps";
import {
  breakpoints,
  radius,
  space,
  useTheme,
  type ThemeColors,
} from "../../src/theme";
import { FadeInView } from "../../src/motion";
import {
  DateTimeFields,
  Button,
  Card,
  ErrorText,
  Field,
  Gate,
  Page,
  PrivatePhoto,
  useAction,
  useI18n,
  useStyles,
} from "../../src/ui";

let claimChannelSequence = 0;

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
  maps_url?: string | null;
  scheduled_at: string;
  status: string;
};
type Participant = { id: string; display_name: string };

function formatMeetingHeadline(iso: string, isEn = false) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const locale = isEn ? "en-GB" : "vi-VN";
  const hhmm = d.toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
  });
  return sameDay
    ? `${isEn ? "Today" : "Hôm nay"}, ${hhmm}`
    : `${d.toLocaleDateString(locale)}, ${hhmm}`;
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
        <Content key={id} id={id} />
      </Gate>
    </Page>
  );
}

function Content({ id }: { id: string }) {
  const { session } = useSession();
  const { colors } = useTheme();
  const { tr, isEn, stateLabel } = useI18n();
  const styles = useStyles();
  const chatStyles = useChatStyles(colors);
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
    [mapsUrl, setMapsUrl] = useState(""),
    [time, setTime] = useState(""),
    [reason, setReason] = useState("");
  const [participantNames, setParticipantNames] = useState<
    Record<string, string>
  >({});
  const [meetingFormOpen, setMeetingFormOpen] = useState(false);
  const [guidanceReadyFor, setGuidanceReadyFor] = useState("");
  const [contactFormOpen, setContactFormOpen] = useState(false);
  const [contacts, setContacts] = useState<ContactProposal[] | null>(null);
  const [contactError, setContactError] = useState(false);
  const [mapsTouched, setMapsTouched] = useState(false);
  const [caseRefresh, setCaseRefresh] = useState(0);
  const requestId = useRef(Crypto.randomUUID());
  const meetingRequestId = useRef(Crypto.randomUUID());
  const contactLoadId = useRef(0);
  const a = useAction();

  const loadContacts = useCallback(async () => {
    const loadId = ++contactLoadId.current;
    try {
      const proposals = await rpc<ContactProposal[]>("list_claim_contacts", {
        p_claim_id: id,
      });
      if (loadId === contactLoadId.current) {
        setContacts(proposals);
        setContactError(false);
      }
    } catch {
      if (loadId === contactLoadId.current) {
        setContacts(null);
        setContactError(true);
      }
    }
  }, [id]);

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
    setGuidanceReadyFor(c.id);
    await loadContacts();
  }

  useFocusEffect(
    useCallback(() => {
      a.run(load);
    }, [id]),
  );

  useEffect(() => {
    const channel = supabase
      .channel(`claim-${id}:${++claimChannelSequence}`)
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
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "claim_contact_proposals",
          filter: `claim_id=eq.${id}`,
        },
        loadContacts,
      )
      .subscribe((status) => {
        // Catch updates made between the initial fetch and Realtime becoming ready.
        if (status === "SUBSCRIBED") void load().catch(() => {});
      });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [id, loadContacts]);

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
        <Text style={styles.text}>
          {tr("Đang tải yêu cầu…", "Loading claim…")}
        </Text>
      </Card>
    );

  const owner = report.owner_id === session!.user.id,
    approved = claim.status === "approved";
  const reportOpen = report.status === "open" && !report.hidden;
  const reviewingClaim = owner && claim.status === "pending" && reportOpen;
  const showGuidance = guidanceReadyFor === id && claim.id === id;
  const twoColumns = isDesktop && !reviewingClaim;
  const isLost = report.kind === "LOST";
  const holder =
    (isLost ? claim.claimant_id : report.owner_id) === session!.user.id;
  const otherId = owner ? claim.claimant_id : report.owner_id;
  const nameOf = (userId: string) =>
    participantNames[userId] || tr("Người dùng", "Member");
  const otherName = nameOf(otherId);
  const contactChatOpen =
    approved && !report.hidden && report.status === "open";
  const hasOwnActiveContact = contacts?.some(
    (p) =>
      p.proposer_id === session!.user.id &&
      (p.status === "proposed" || p.status === "accepted"),
  );
  const transcript = [
    ...messages.map((item) => ({ type: "message" as const, item })),
    ...(contacts ?? []).map((item) => ({ type: "contact" as const, item })),
  ].sort((left, right) =>
    left.item.created_at.localeCompare(right.item.created_at),
  );
  const activeMeeting =
    meeting?.status === "proposed" || meeting?.status === "accepted";
  const categoryIcon: IconName =
    report.category in { electronics: 1, documents: 1, keys: 1, bags: 1, pets: 1 }
      ? (report.category as IconName)
      : "package";

  function openMeetingForm() {
    setContactFormOpen(false);
    setPlace(meeting?.place || "");
    setMapsUrl(meeting?.maps_url || "");
    setMapsTouched(false);
    setTime(meeting?.scheduled_at || "");
    setMeetingFormOpen(true);
  }

  function openMeetingMap() {
    if (!meeting) return;
    void a.run(async () => {
      if (meeting.maps_url && !validMapsUrl(meeting.maps_url))
        throw new Error(
          tr("Liên kết Google Maps không hợp lệ.", "Invalid Google Maps link."),
        );
      await Linking.openURL(meeting.maps_url || mapsSearchUrl(meeting.place));
    });
  }

  const pendingDecisionBlock = reviewingClaim && (
    <Card>
      <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
        {isLost
          ? tr("Xác nhận kết nối trả đồ", "Review return connection")
          : tr("Xét duyệt yêu cầu", "Review Claim")}
      </Text>
      <Text style={styles.muted}>
        {isLost
          ? tr(
              "Đối chiếu thông tin người nhặt gửi rồi chấp thuận để trao đổi riêng. Người nhặt vẫn cần kiểm tra bằng chứng sở hữu của bạn trước khi giao đồ.",
              "Check the finder's details, then accept to chat privately. The finder must still verify your ownership before handing over the item.",
            )
          : tr(
              "Kiểm tra bằng chứng riêng trước khi đồng ý. Mỗi tin chỉ có một yêu cầu được chấp thuận.",
              "Verify private proof before approving. Only one claim can be approved per report.",
            )}
      </Text>
      <View
        style={{
          backgroundColor: colors.surface,
          borderRadius: radius.control,
          padding: space.md,
          gap: 4,
        }}
      >
        <Text style={styles.label}>
          {tr("Gợi ý đối chiếu trước khi duyệt", "Verification checklist")}
        </Text>
        {verificationHints(report.category).map((h) => (
          <Text key={h.label} style={styles.muted}>
            • {h.label}
          </Text>
        ))}
      </View>
      <View style={styles.row}>
        <Button
          title={tr("Chấp thuận", "Approve")}
          disabled={a.busy}
          onPress={() =>
            a.run(() =>
              change("decide_claim", { p_claim_id: id, p_approve: true }),
            )
          }
        />
        <Button
          title={tr("Từ chối", "Reject")}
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

  const evidencePanel = Boolean(evidence) && (
    <Card>
      <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
        {isLost
          ? tr("Thông tin đồ nhặt được", "Found-item details")
          : tr("Bằng chứng riêng", "Private Proof")}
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
        {tr(
          "Không đưa bằng chứng này vào tin công khai.",
          "Never share this proof in public reports.",
        )}
      </Text>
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
                      claim.handover_review_state === "pending" ||
                      claim.handover_review_state === "unverified" ||
                      claim.status === "disputed"
                        ? colors.amberDot
                        : colors.emerald,
                  },
                ]}
              />
              <Text style={chatStyles.peerSub} numberOfLines={1}>
                {holder
                  ? tr("Người nhận đồ", "Recipient")
                  : tr("Người giữ đồ", "Item holder")}{" "}
                · {stateLabel(claimStatusKey(claim))}
              </Text>
            </View>
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr("Làm mới trạng thái", "Refresh status")}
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
          {isDesktop && (
            <Text style={chatStyles.refreshText}>
              {tr("Làm mới", "Refresh")}
            </Text>
          )}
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
                    ? isLost
                      ? tr(
                          "Kết nối trả đồ đã được duyệt",
                          "Return connection approved",
                        )
                      : tr(
                          "Yêu cầu nhận đồ đã được duyệt",
                          "Ownership claim approved",
                        )
                    : `${tr("Trạng thái", "Status")}: ${stateLabel(claimStatusKey(claim))}`}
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
        {showGuidance && (
          <ClaimNextStep
            claimStatus={claim.status}
            reportOpen={reportOpen}
            lostPost={isLost}
            ownsReport={owner}
            holder={holder}
            peerName={otherName}
            meeting={meeting && {
              status: meeting.status,
              proposedByMe: meeting.proposer_id === session!.user.id,
              when: formatMeetingHeadline(meeting.scheduled_at, isEn),
              place: meeting.place,
              hasPin: Boolean(meeting.maps_url),
            }}
            scheduleOpen={meetingFormOpen}
            busy={a.busy}
            onSchedule={openMeetingForm}
            onDirections={openMeetingMap}
          />
        )}
        {reviewingClaim && evidencePanel}
        {pendingDecisionBlock}

        {/* Meeting Card */}
        {meeting && (
          <View style={chatStyles.meetingCard} testID="meeting-card">
            <View style={chatStyles.meetingTopRow}>
              <Icon
                name={meeting.status === "accepted" ? "checkCircle" : "calendar"}
                size={15}
                color={colors.emerald}
              />
              <Text
                accessibilityRole="header"
                aria-level={3}
                style={chatStyles.meetingKicker}
              >
                {meeting.status === "accepted"
                  ? tr("Lịch hẹn đã xác nhận", "Confirmed appointment")
                  : `${tr("Lịch hẹn nhận đồ", "Handover appointment")} · ${stateLabel(meeting.status)}`}
              </Text>
            </View>
            <Text style={chatStyles.meetingTime}>
              {formatMeetingHeadline(meeting.scheduled_at, isEn)}
            </Text>
            <View style={chatStyles.meetingPlaceRow}>
              <Icon name="pin" size={15} color={colors.muted} />
              <Text style={[styles.muted, { flex: 1 }]}>
                {meeting.place} · {nameOf(meeting.proposer_id)}{" "}
                {tr("đề xuất", "proposed")}
              </Text>
            </View>
            {!(showGuidance && approved && reportOpen && meeting.status === "accepted") && (
              <Button
                title={meeting.maps_url
                  ? tr("Xem ghim trên Google Maps", "View pin on Google Maps")
                  : tr("Tìm địa chỉ trên Google Maps", "Find address on Google Maps")}
                secondary
                icon="pin"
                disabled={a.busy}
                onPress={openMeetingMap}
              />
            )}
            {approved && activeMeeting && (
              <View style={chatStyles.meetingFooter}>
                <View style={[styles.row, { gap: space.sm }]}>
                  {meeting.status === "proposed" &&
                    meeting.proposer_id !== session!.user.id && (
                      <Button
                        title={tr("Đồng ý lịch hẹn", "Accept")}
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
                    title={tr("Đề xuất lại lịch hẹn", "Reschedule")}
                    secondary
                    disabled={a.busy || meetingFormOpen}
                    onPress={openMeetingForm}
                  />
                  <Button
                    title={tr("Hủy lịch hẹn", "Cancel")}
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

        {/* Inline Meeting Form */}
        {approved && meetingFormOpen && (
          <View style={chatStyles.meetingCard} testID="meeting-form">
            <Text
              accessibilityRole="header"
              aria-level={3}
              style={{ fontSize: 16, fontWeight: "700", color: colors.ink }}
            >
              {tr("Đề xuất lịch nhận đồ", "Propose Appointment")}
            </Text>
            <Text style={styles.muted}>
              {tr(
                `Chọn nơi công cộng thuận tiện. ${otherName} sẽ nhận được đề xuất ngay trong cuộc trò chuyện.`,
                `Pick a convenient public place. ${otherName} will receive the proposal right in the chat.`,
              )}
            </Text>
            {activeMeeting && (
              <Text style={styles.muted}>
                {tr(
                  "Gửi lịch mới sẽ thay thế lịch hiện tại. Hai bên cần đồng ý lịch mới trước khi bàn giao.",
                  "Submitting a new proposal replaces the current schedule. Both sides must accept before handover.",
                )}
              </Text>
            )}
            <Field
              label={tr("Địa điểm hẹn", "Meeting place")}
              maxLength={200}
              value={place}
              onChangeText={setPlace}
            />
            <Field
              label={tr(
                "Liên kết Google Maps (không bắt buộc)",
                "Google Maps link (optional)",
              )}
              hint={tr(
                "Mở Google Maps → chọn địa điểm hoặc thả ghim → Chia sẻ → Sao chép liên kết rồi dán vào đây.",
                "Open Google Maps → choose a place or drop a pin → Share → Copy link, then paste it here.",
              )}
              placeholder="https://maps.app.goo.gl/..."
              maxLength={2048}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              value={mapsUrl}
              onChangeText={setMapsUrl}
            />
            <ErrorText
              error={
                mapsTouched && mapsUrl.trim() && !validMapsUrl(mapsUrl.trim())
                  ? tr(
                      "Hãy dán liên kết chia sẻ từ Google Maps (https://maps.app.goo.gl/… hoặc google.com/maps/…).",
                      "Paste a Google Maps share link (https://maps.app.goo.gl/… or google.com/maps/…).",
                    )
                  : ""
              }
            />
            <View style={styles.row}>
              <Button
                title={tr(
                  "Mở Google Maps chọn địa điểm",
                  "Choose a place in Google Maps",
                )}
                secondary
                icon="pin"
                disabled={a.busy}
                onPress={() =>
                  a.run(async () => {
                    await Linking.openURL(mapsSearchUrl(place || "Đà Nẵng"));
                  })
                }
              />
            </View>
            <DateTimeFields
              label={tr("Lịch hẹn", "Schedule")}
              value={time}
              onChange={setTime}
            />
            <ErrorText error={a.error} />
            <View style={styles.row}>
              <Button
                title={tr("Gửi đề xuất lịch hẹn", "Send proposal")}
                icon="calendar"
                disabled={a.busy || place.trim().length < 3 || !time}
                onPress={() =>
                  a.run(async () => {
                    setMapsTouched(true);
                    if (mapsUrl.trim() && !validMapsUrl(mapsUrl.trim()))
                      throw new Error(
                        tr(
                          "Liên kết Google Maps không hợp lệ.",
                          "Invalid Google Maps link.",
                        ),
                      );
                    const d = new Date(time);
                    if (!Number.isFinite(d.getTime()))
                      throw new Error("Thời gian không hợp lệ");
                    await change("propose_meeting", {
                      p_claim_id: id,
                      p_place: place,
                      p_maps_url: mapsUrl.trim() || null,
                      p_scheduled_at: d.toISOString(),
                      p_request_id: meetingRequestId.current,
                    });
                    meetingRequestId.current = Crypto.randomUUID();
                    setPlace("");
                    setMapsUrl("");
                    setTime("");
                    setMeetingFormOpen(false);
                  })
                }
              />
              <Button
                title={tr("Đóng biểu mẫu", "Close")}
                secondary
                disabled={a.busy}
                onPress={() => setMeetingFormOpen(false)}
              />
            </View>
          </View>
        )}

        {/* Messages */}
        {!approved && !transcript.length && (
          <View style={chatStyles.systemNotice}>
            <Text style={[styles.muted, { textAlign: "center" }]}>
              Chat mở khi yêu cầu được chấp thuận. Lịch sử chỉ hiển thị cho hai
              bên.
            </Text>
          </View>
        )}

        {approved && !transcript.length && (
          <View style={chatStyles.systemNotice}>
            <Text style={[styles.muted, { textAlign: "center" }]}>
              {tr(
                "Trao đổi tại đây, hoặc dùng nút Lịch hẹn và Liên lạc để gửi đề xuất.",
                "Chat here, or use Schedule and Contact to send a proposal.",
              )}
            </Text>
          </View>
        )}

        <View style={{ gap: 12 }}>
          {transcript.map((entry) => {
            if (entry.type === "contact") {
              const proposal = entry.item;
              return (
                <ContactCard
                  key={proposal.id}
                  proposal={proposal}
                  own={proposal.proposer_id === session!.user.id}
                  peer={otherName}
                  chatOpen={contactChatOpen}
                  onChange={loadContacts}
                  style={chatStyles.meetingCard}
                />
              );
            }
            const m = entry.item;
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
                    isOwn && { color: colors.ownBubbleSub },
                  ]}
                >
                  {nameOf(m.sender_id)}
                  {isOwn ? tr(" (bạn)", " (you)") : ""}
                </Text>
                <Text
                  style={[
                    chatStyles.bubbleBody,
                    isOwn && { color: colors.onPrimary },
                  ]}
                >
                  {m.body}
                </Text>
                <Text
                  style={[
                    chatStyles.bubbleTime,
                    isOwn && { color: colors.ownBubbleSub },
                  ]}
                >
                  {formatMessageTime(m.created_at)}
                </Text>
              </View>
            );
          })}
        </View>

        {approved && (
          <View style={styles.row}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={tr(
                "Đề xuất lịch nhận đồ",
                "Propose appointment",
              )}
              accessibilityState={{ expanded: meetingFormOpen }}
              disabled={a.busy}
              onPress={() => {
                if (meetingFormOpen) setMeetingFormOpen(false);
                else openMeetingForm();
              }}
              style={({ pressed }) => [
                chatStyles.composerAction,
                (pressed || meetingFormOpen) && {
                  backgroundColor: colors.surfaceHover,
                },
              ]}
            >
              <Icon name="calendar" size={18} color={colors.ink} />
              <Text style={styles.label}>{tr("Lịch hẹn", "Schedule")}</Text>
            </Pressable>
            {contactChatOpen && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={tr(
                  "Đề xuất chia sẻ liên lạc",
                  "Offer contact details",
                )}
                accessibilityHint={
                  hasOwnActiveContact
                    ? tr(
                        "Thu hồi đề xuất hiện tại để gửi đề xuất mới.",
                        "Revoke your current offer before sending another.",
                      )
                    : undefined
                }
                accessibilityState={{
                  expanded: contactFormOpen && !hasOwnActiveContact,
                }}
                disabled={contacts === null || hasOwnActiveContact}
                onPress={() => {
                  setMeetingFormOpen(false);
                  setContactFormOpen((open) => !open);
                }}
                style={({ pressed }) => [
                  chatStyles.composerAction,
                  (pressed || contactFormOpen) &&
                    !hasOwnActiveContact && {
                      backgroundColor: colors.surfaceHover,
                    },
                  (contacts === null || hasOwnActiveContact) && { opacity: 0.5 },
                ]}
              >
                <Icon name="contact" size={18} color={colors.ink} />
                <Text style={styles.label}>{tr("Liên lạc", "Contact")}</Text>
              </Pressable>
            )}
          </View>
        )}
        {contactChatOpen && contactError && (
          <ErrorText
            error={tr(
              "Chưa tải được đề xuất liên lạc. Hãy bấm Làm mới.",
              "Couldn't load contact proposals. Use Refresh to retry.",
            )}
          />
        )}
        {contactChatOpen && contactFormOpen && !hasOwnActiveContact && (
          <ContactForm
            claimId={id}
            onClose={() => setContactFormOpen(false)}
            onChange={loadContacts}
            style={chatStyles.meetingCard}
          />
        )}

        {/* Handover Action Block embedded in conversation */}
        {!claim.handover_review_state && (
          <Handover
            key={`${id}:${meeting?.id}:${meeting?.status}:${claim.status}`}
            claimId={id}
            claimStatus={claim.status}
            holder={holder}
            accepted={meeting?.status === "accepted"}
            recipientName={otherName}
            embedded
            onChange={load}
          />
        )}
      </View>

      {/* Bottom Pill Composer Bar */}
      {approved && (
        <View style={chatStyles.composerBar}>
          <TextInput
            accessibilityLabel={tr("Tin nhắn", "Message")}
            placeholder={tr(`Nhắn cho ${otherName}…`, `Message ${otherName}…`)}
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
            accessibilityLabel={tr("Gửi tin nhắn", "Send message")}
            disabled={a.busy || !body.trim()}
            onPress={() => a.run(sendMessage)}
            style={({ pressed }) => [
              chatStyles.sendBtn,
              (a.busy || !body.trim()) && { opacity: 0.45 },
              pressed && { backgroundColor: colors.greenHover },
            ]}
          >
            <Icon name="send" size={18} color={colors.onPrimary} />
          </Pressable>
        </View>
      )}
    </View>
  );

  const sidePanel = (
    <View style={{ gap: space.lg }}>
      {!reviewingClaim && evidencePanel}

      {!owner && ["pending", "approved"].includes(claim.status) && (
        <Button
          title={
            isLost
              ? tr("Rút kết nối trả đồ", "Withdraw return connection")
              : tr("Rút yêu cầu nhận đồ", "Withdraw claim")
          }
          secondary
          fullWidth
          disabled={a.busy}
          onPress={() =>
            a.run(() => change("withdraw_claim", { p_claim_id: id }))
          }
        />
      )}

      {claim.handover_review_state && (
        <Card>
          <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
            {stateLabel(claimStatusKey(claim))}
          </Text>
          <Text style={styles.muted}>
            {claim.handover_review_state === "pending"
              ? tr(
                  "Xem hạn và gửi giải trình trong hồ sơ bên dưới.",
                  "Check the deadline and respond in the case record below.",
                )
              : claim.handover_review_state === "confirmed"
                ? tr(
                    "Quản trị viên đã xem hồ sơ và xác minh việc giao đồ. Xem lý do quyết định bên dưới.",
                    "An administrator reviewed the case and verified the handover. See the decision below.",
                  )
                : tr(
                    "Quản trị viên đã đóng hồ sơ nhưng chưa xác minh được người nhận đã nhận đồ. Xem lý do quyết định bên dưới.",
                    "The administrator closed the case without verifying that the recipient received the item. See the decision below.",
                  )}
          </Text>
        </Card>
      )}

      {claim.handover_review_state !== "pending" &&
        ["approved", "completed"].includes(claim.status) && (
          <Card>
            <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
              {tr("Báo cáo vấn đề bàn giao", "Report Handover Issue")}
            </Text>
            <Field
              label={tr("Nội dung tranh chấp", "Issue details")}
              value={reason}
              onChangeText={setReason}
              multiline
              maxLength={2000}
            />
            <Button
              title={
                holder
                  ? tr("Báo cáo vấn đề giao trả", "Report handover issue")
                  : tr(
                      "Tôi chưa nhận được đồ / Báo cáo vấn đề",
                      "Item not received / Report issue",
                    )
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
        claimId={id}
        refreshKey={`${claim.status}:${claim.handover_review_state}:${caseRefresh}`}
      />

      {claim.status === "disputed" && !claim.handover_review_state && (
        <Card>
          <Text style={styles.text}>
            {tr(
              "Giao trả đang tạm dừng để quản trị viên xem xét. Không thể hoàn tất trong thời gian này.",
              "Handover is paused for administrator review and cannot be completed during this period.",
            )}
          </Text>
        </Card>
      )}

      {claim.status === "completed" && !claim.handover_review_state && (
        <Card>
          <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
            {tr("Giao trả đã hoàn tất", "Handover Completed")}
          </Text>
          <Text style={styles.muted}>
            {tr(
              "Lịch sử bàn giao được lưu lại. Nếu chưa nhận được đồ hoặc có vấn đề, bạn vẫn có thể báo cáo để được xem xét.",
              "Handover history is recorded. If you did not receive the item or encountered an issue, you can still report it for review.",
            )}
          </Text>
        </Card>
      )}
    </View>
  );

  return (
    <FadeInView
      duration={280}
      style={[
        chatStyles.layout,
        twoColumns && { flexDirection: "row", alignItems: "flex-start" },
      ]}
    >
      <View style={twoColumns ? { flex: 1.45, minWidth: 0 } : { width: "100%" }}>
        {chatPanel}
      </View>
      <View style={twoColumns ? { width: 380, flexShrink: 0 } : { width: "100%" }}>
        {sidePanel}
      </View>
    </FadeInView>
  );
}

function useChatStyles(colors: ThemeColors) {
  return useMemo(
    () =>
      StyleSheet.create({
  layout: {
    width: "100%",
    maxWidth: 1184,
    alignSelf: "center",
    gap: space.xl,
  },
  shell: {
    backgroundColor: colors.card,
    borderRadius: radius.card,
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
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    backgroundColor: colors.avatarBg,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.avatarInk,
  },
  peerName: {
    fontSize: 15.5,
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
    width: 6,
    height: 6,
    borderRadius: 2,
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
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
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
    width: 42,
    height: 42,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  reportThumbFallback: {
    width: 42,
    height: 42,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "center",
  },
  reportTitle: {
    fontSize: 14,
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
    backgroundColor: colors.bg,
    padding: 18,
    gap: 16,
    minHeight: 320,
  },
  meetingCard: {
    backgroundColor: colors.card,
    borderRadius: radius.control,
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
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: "700",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: colors.emerald,
  },
  meetingTime: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: "700",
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
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
    gap: 4,
  },
  otherBubble: {
    alignSelf: "flex-start",
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderTopLeftRadius: 3,
  },
  ownBubble: {
    alignSelf: "flex-end",
    backgroundColor: colors.green,
    borderTopRightRadius: 3,
  },
  senderLabel: {
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: "600",
    color: colors.muted,
  },
  bubbleBody: {
    fontSize: 14.5,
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
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  composerAction: {
    minHeight: 48,
    flexDirection: "row",
    flexShrink: 1,
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "center",
  },
  composerInput: {
    flex: 1,
    minHeight: 36,
    maxHeight: 112,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.control,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    lineHeight: 20,
    color: colors.ink,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: colors.green,
    alignItems: "center",
    justifyContent: "center",
  },
      }),
    [colors],
  );
}
