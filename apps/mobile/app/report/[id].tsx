import { useCallback, useState } from "react";
import {
  Platform,
  Pressable,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import {
  Link,
  useFocusEffect,
  useLocalSearchParams,
  router,
} from "expo-router";
import * as Crypto from "expo-crypto";
import {
  claimStatusKey,
  reportStatusKey,
  rpc,
  supabase,
  unwrap,
  type Claim,
  type Media,
  type Report,
} from "../../src/client";
import { useSession } from "../../src/session";
import { pickPhoto, uploadPhoto, type PickedPhoto } from "../../src/photos";
import { verificationHints } from "../../src/privacy";
import { breakpoints, radius, space, useTheme } from "../../src/theme";
import { Icon } from "../../src/icons";
import { FadeInView, SkeletonBox } from "../../src/motion";
import {
  Button,
  Card,
  Chips,
  ErrorText,
  Field,
  Gate,
  Page,
  PrivatePhoto,
  ReportList,
  StatusBadge,
  useAction,
  useI18n,
  useStyles,
} from "../../src/ui";

export default function Detail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { tr } = useI18n();
  return (
    <Page title={tr("Chi tiết tin đăng", "Report Details")} wide>
      <Gate>
        <Content key={id} id={id} />
      </Gate>
    </Page>
  );
}

function Content({ id }: { id: string }) {
  const { session } = useSession();
  const { colors } = useTheme();
  const { tr, categoryLabel, stateLabel, dateLocale } = useI18n();
  const s = useStyles();
  const { width } = useWindowDimensions();
  const isDesktop = width >= breakpoints.desktop;

  const [report, setReport] = useState<Report | null>(null),
    [posterName, setPosterName] = useState<string | null>(null),
    [media, setMedia] = useState<Media[]>([]),
    [matches, setMatches] = useState<Report[]>([]),
    [claims, setClaims] = useState<Claim[]>([]),
    [lost, setLost] = useState<Report[]>([]),
    [lostId, setLostId] = useState(""),
    [evidence, setEvidence] = useState(""),
    [photo, setPhoto] = useState<PickedPhoto | null>(null),
    [claimId, setClaimId] = useState(""),
    [requestId] = useState(Crypto.randomUUID),
    [abuse, setAbuse] = useState(""),
    [notice, setNotice] = useState(""),
    [availability, setAvailability] = useState<
      "loading" | "missing" | "deleted"
    >("loading"),
    [confirmation, setConfirmation] = useState<
      "archive" | "delete" | "recovered" | null
    >(null);
  const a = useAction();

  async function load() {
    const r = unwrap(
      await supabase.from("reports").select("*").eq("id", id).maybeSingle(),
    ) as Report | null;
    setReport(r);
    if (!r) {
      setAvailability("missing");
      return;
    }
    const [mediaResult, name] = await Promise.all([
      supabase.from("media").select("*").eq("report_id", id),
      rpc<string | null>("report_author_name", { p_report_id: id }).catch(
        () => null,
      ),
    ]);
    setPosterName(name);
    setMedia(unwrap(mediaResult));
    setMatches(await rpc<Report[]>("get_suggestions", { p_report_id: id }));
    setClaims(
      unwrap(await supabase.from("claims").select("*").eq("report_id", id)),
    );
    setLost(
      unwrap(
        await supabase
          .from("reports")
          .select("*")
          .eq("owner_id", session!.user.id)
          .eq("kind", "LOST")
          .eq("status", "open"),
      ),
    );
  }

  useFocusEffect(
    useCallback(() => {
      a.run(load);
    }, [id]),
  );

  async function submit() {
    let c = claimId;
    if (!c) {
      c = await rpc<string>("submit_claim", {
        p_report_id: id,
        p_evidence: evidence,
        p_lost_report_id: report?.kind === "FOUND" ? lostId || null : null,
        p_request_id: requestId,
      });
      setClaimId(c);
    }
    if (photo) {
      await uploadPhoto(photo, { claim_id: c });
      setPhoto(null);
    }
    router.push({ pathname: "/claim/[id]", params: { id: c } });
  }

  if (availability !== "loading" && !report)
    return (
      <Card>
        <Text
          accessibilityRole="header"
          aria-level={2}
          accessibilityLiveRegion="polite"
          style={s.h2}
        >
          {availability === "deleted"
            ? tr("Đã xóa tin vĩnh viễn", "Post permanently deleted")
            : tr(
                "Tin không còn tồn tại hoặc không thể xem",
                "This post no longer exists or is unavailable",
              )}
        </Text>
        <View style={s.row}>
          <Button
            title={tr("Về Khám phá", "Back to Discover")}
            onPress={() => router.replace("/")}
          />
        </View>
      </Card>
    );

  if (!report)
    return (
      <Card>
        <ErrorText error={a.error} />
        {a.error ? (
          <Button
            title={tr("Thử tải lại", "Try again")}
            secondary
            onPress={() => a.run(load)}
          />
        ) : (
          <View style={{ gap: space.md }}>
            <SkeletonBox
              style={{ height: 28, width: "60%", borderRadius: 8 }}
            />
            <SkeletonBox
              style={{ height: 18, width: "90%", borderRadius: 6 }}
            />
            <SkeletonBox
              style={{ height: 180, width: 240, borderRadius: 16 }}
            />
            <Text style={s.muted}>
              {tr("Đang tải tin…", "Loading report…")}
            </Text>
          </View>
        )}
      </Card>
    );

  const owner = report.owner_id === session!.user.id;
  const isLost = report.kind === "LOST";
  const hints = verificationHints(report.category);
  const canRemove = owner && !report.hidden && report.status === "open";
  const canDelete =
    owner && !report.hidden && ["open", "archived"].includes(report.status);
  const confirmingRemoval = canRemove && confirmation === "archive";
  const confirmingDeletion = canDelete && confirmation === "delete";
  const canMarkRecovered = canRemove && isLost;
  const confirmingRecovered = canMarkRecovered && confirmation === "recovered";

  function toggleConfirmation(next: "archive" | "delete" | "recovered") {
    a.setError("");
    setNotice("");
    setConfirmation(confirmation === next ? null : next);
  }

  const mainColumn = (
    <View style={{ gap: space.lg }}>
      <FadeInView duration={280}>
        <Card>
          <View style={[s.row, { justifyContent: "space-between" }]}>
            <View style={s.row}>
              <StatusBadge
                label={isLost ? tr("Mất đồ", "Lost") : tr("Nhặt được", "Found")}
                tone={isLost ? "amber" : "emerald"}
                dot
              />
              <StatusBadge
                label={`${report.self_recovered_at ? tr("Đã tự tìm thấy", "Found it myself") : stateLabel(reportStatusKey(report.status, report.return_unverified))}${report.hidden ? tr(" · Đang ẩn", " · Hidden") : ""}`}
                tone={
                  report.self_recovered_at
                    ? "emerald"
                    : report.status === "open"
                      ? "neutral"
                      : "amber"
                }
              />
            </View>
            <Text style={[s.muted, { fontSize: 13 }]}>
              {categoryLabel(report.category)}
            </Text>
          </View>

          <Text accessibilityRole="header" aria-level={2} style={s.title}>
            {report.title}
          </Text>

          <View style={[s.row, { gap: space.sm }]}>
            <Icon name="user" size={15} color={colors.muted} />
            <Text style={s.muted}>
              {tr("Người đăng: ", "Posted by: ")}
              <Text style={{ color: colors.ink, fontWeight: "600" }}>
                {posterName ||
                  (owner
                    ? tr("Bạn", "You")
                    : tr("Người dùng LostLink", "LostLink user"))}
              </Text>
            </Text>
          </View>

          <View
            style={[
              s.row,
              {
                gap: space.lg,
                backgroundColor: colors.surface,
                paddingHorizontal: space.md,
                paddingVertical: 10,
                borderRadius: radius.control,
              },
            ]}
          >
            <View style={s.row}>
              <Icon name="pin" size={14} color={colors.muted} />
              <Text style={[s.muted, { color: colors.ink, fontWeight: "500" }]}>
                {report.area}
              </Text>
            </View>
            <View style={s.row}>
              <Icon name="clock" size={15} color={colors.muted} />
              <Text style={s.muted}>
                {new Date(report.occurred_at).toLocaleString(dateLocale)}
              </Text>
            </View>
          </View>

          {media.length > 0 && (
            <View style={[s.row, { gap: space.md }]}>
              {media.map((m) => (
                <PrivatePhoto
                  id={m.id}
                  key={m.id}
                  style={[
                    s.photo,
                    media.length === 1
                      ? {
                          width: "100%",
                          height: undefined,
                          aspectRatio: 16 / 10,
                        }
                      : { width: 240, height: 180 },
                  ]}
                />
              ))}
            </View>
          )}

          <Text style={[s.text, { lineHeight: 26 }]}>{report.description}</Text>

          {(canRemove || canDelete) && (
            <View
              style={[
                s.row,
                {
                  paddingTop: space.md,
                  borderTopWidth: 1,
                  borderTopColor: colors.line,
                },
              ]}
            >
              {canMarkRecovered && (
                <Button
                  title={tr("Tôi đã tìm thấy đồ", "I found my item")}
                  icon="check"
                  minHeight={48}
                  expanded={confirmingRecovered}
                  disabled={a.busy}
                  onPress={() => toggleConfirmation("recovered")}
                />
              )}
              {canRemove && (
                <Link
                  href={{ pathname: "/report/new", params: { edit: id } }}
                  asChild
                >
                  <Button
                    title={tr("Sửa tin", "Edit")}
                    secondary
                    minHeight={48}
                    onPress={() => {}}
                  />
                </Link>
              )}
              {canRemove && (
                <Button
                  title={tr("Gỡ tin", "Take down post")}
                  secondary
                  minHeight={48}
                  expanded={confirmingRemoval}
                  disabled={a.busy}
                  onPress={() => toggleConfirmation("archive")}
                />
              )}
              {canDelete && (
                <Button
                  title={tr("Xóa tin", "Delete post")}
                  destructive
                  minHeight={48}
                  expanded={confirmingDeletion}
                  disabled={a.busy}
                  onPress={() => toggleConfirmation("delete")}
                />
              )}
            </View>
          )}
          {(confirmingRemoval || confirmingDeletion || confirmingRecovered) && (
            <View
              style={{
                gap: space.sm,
                padding: space.md,
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: confirmingDeletion
                  ? colors.redBorder
                  : colors.line,
                borderRadius: radius.control,
              }}
            >
              <Text accessibilityRole="header" aria-level={3} style={s.h2}>
                {confirmingDeletion
                  ? tr("Xóa tin vĩnh viễn?", "Permanently delete this post?")
                  : confirmingRecovered
                    ? tr("Kết thúc tìm kiếm?", "End this search?")
                    : tr(
                        "Gỡ tin khỏi Khám phá?",
                        "Take this post out of Discover?",
                      )}
              </Text>
              <Text style={s.text} accessibilityLiveRegion="polite">
                {confirmingDeletion
                  ? tr(
                      `Tin “${report.title}” và ảnh đính kèm sẽ bị xóa. Bạn không thể khôi phục tin này.`,
                      `“${report.title}” and its photos will be deleted. You cannot restore this post.`,
                    )
                  : confirmingRecovered
                    ? tr(
                        "Tin sẽ rời Khám phá và vẫn nằm trong Tin của tôi. Các yêu cầu đang chờ sẽ đóng. Nếu đang có giao trả hoặc tranh chấp, hãy xử lý hồ sơ trước.",
                        "The post will leave Discover and stay in My posts. Pending requests will close. Resolve any active handover or dispute first.",
                      )
                    : tr(
                        "Tin sẽ biến mất khỏi Khám phá và kết quả tìm kiếm. Tin vẫn nằm trong Tin của tôi, và người có liên kết cũ vẫn có thể xem. Yêu cầu đang chờ sẽ bị từ chối.",
                        "The post will disappear from Discover and search results. It stays in My reports, and people with an old link can still view it. Pending requests will be declined.",
                      )}
              </Text>
              <View style={s.row}>
                <Button
                  title={tr("Giữ tin", "Keep post")}
                  minHeight={48}
                  secondary
                  disabled={a.busy}
                  onPress={() => {
                    setConfirmation(null);
                    a.setError("");
                  }}
                />
                <Button
                  title={
                    confirmingDeletion
                      ? tr("Xóa vĩnh viễn", "Delete permanently")
                      : confirmingRecovered
                        ? tr("Xác nhận đã tìm thấy", "Confirm item found")
                        : tr("Xác nhận gỡ tin", "Confirm take down")
                  }
                  destructive={confirmingDeletion}
                  minHeight={48}
                  loading={a.busy}
                  onPress={() =>
                    a.run(async () => {
                      if (confirmingDeletion) {
                        await rpc("delete_own_report", { p_report_id: id });
                        setConfirmation(null);
                        setAvailability("deleted");
                        setReport(null);
                        return;
                      }
                      await rpc(
                        confirmingRecovered
                          ? "mark_report_self_recovered"
                          : "archive_report",
                        { p_report_id: id },
                      );
                      setConfirmation(null);
                      await load();
                      setNotice(
                        confirmingRecovered
                          ? tr(
                              "Đã kết thúc tìm kiếm. Bạn có thể xem lại tin trong Tin của tôi.",
                              "Search ended. You can revisit this post in My posts.",
                            )
                          : tr(
                              "Đã gỡ tin. Bạn vẫn có thể xem tin trong Tin của tôi.",
                              "Post taken down. You can still view it in My reports.",
                            ),
                      );
                    })
                  }
                />
              </View>
            </View>
          )}
          <ErrorText error={a.error} />
          {Boolean(notice) && (
            <View
              style={{
                backgroundColor: colors.greenSoft,
                borderRadius: radius.control,
                padding: space.md,
              }}
            >
              <Text
                accessibilityLiveRegion="polite"
                style={[s.text, { color: colors.ink }]}
              >
                {notice}
              </Text>
            </View>
          )}
        </Card>
      </FadeInView>

      {report.status === "open" &&
        !owner &&
        !claims.some((c) =>
          ["pending", "approved", "disputed", "completed"].includes(c.status),
        ) && (
          <FadeInView delay={80} duration={300}>
            <Card>
              <View style={s.row}>
                <Icon name="shield" size={18} color={colors.emerald} />
                <Text accessibilityRole="header" aria-level={2} style={s.h2}>
                  {isLost
                    ? tr("Bạn nhặt được đồ này?", "Did you find this item?")
                    : tr("Đây có thể là đồ của bạn?", "Could this be yours?")}
                </Text>
              </View>
              {isLost ? (
                <Text style={s.muted}>
                  {tr(
                    "Gửi thông tin riêng cho người mất. Khi họ chấp thuận, hai bạn có thể chat và hẹn trả đồ. Hãy đối chiếu bằng chứng sở hữu trước khi giao.",
                    "Send private details to the person who lost the item. Once accepted, you can chat and arrange a return. Verify their ownership before handing it over.",
                  )}
                </Text>
              ) : (
                <View style={{ gap: 6 }}>
                  <Text style={s.muted}>
                    {tr(
                      `Gợi ý thông tin nên mô tả cho nhóm ${categoryLabel(report.category)} (bấm để chèn nhanh):`,
                      `Suggested proof details for ${categoryLabel(report.category)} (tap to insert):`,
                    )}
                  </Text>
                  <View style={s.row}>
                    {hints.map((h) => (
                      <Pressable
                        key={h.label}
                        accessibilityRole="button"
                        disabled={Boolean(claimId)}
                        onPress={() =>
                          setEvidence((prev) =>
                            prev.trim()
                              ? `${prev.trim()}\n- ${h.template}`
                              : `- ${h.template}`,
                          )
                        }
                        style={({ pressed }) => ({
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: radius.sm,
                          borderWidth: 1,
                          borderColor: colors.line,
                          backgroundColor: pressed
                            ? colors.surfaceHover
                            : colors.surface,
                        })}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "600",
                            color: colors.ink,
                          }}
                        >
                          + {h.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}
              <Field
                label={
                  isLost
                    ? tr(
                        "Thông tin đồ nhặt được (riêng tư)",
                        "Private found-item details",
                      )
                    : tr("Bằng chứng sở hữu riêng", "Private ownership proof")
                }
                placeholder={
                  isLost
                    ? tr(
                        "Bạn nhặt ở đâu, khi nào và đặc điểm để người mất đối chiếu…",
                        "Where and when you found it, and details the owner can verify…",
                      )
                    : tr(
                        "Đặc điểm chỉ chủ sở hữu biết, vật bên trong, dấu riêng…",
                        "Details only the owner would know, contents inside, unique marks…",
                      )
                }
                multiline
                maxLength={3000}
                value={evidence}
                onChangeText={setEvidence}
                editable={!claimId}
              />
              <Text style={s.muted}>
                {tr(
                  "Chỉ bạn và người đăng tin đọc phần này.",
                  "Only you and the report author can read these details.",
                )}
              </Text>
              {!isLost && (
                <>
                  <Text style={s.muted}>
                    {tr(
                      "Liên kết tin mất của bạn (tùy chọn)",
                      "Link your lost report (optional)",
                    )}
                  </Text>
                  <Chips
                    value={lostId}
                    onChange={setLostId}
                    options={{
                      "": tr("Không liên kết", "None"),
                      ...Object.fromEntries(lost.map((r) => [r.id, r.title])),
                    }}
                  />
                </>
              )}
              <View style={s.row}>
                <Button
                  secondary
                  icon="image"
                  title={
                    photo
                      ? tr("Đổi ảnh bằng chứng", "Change proof photo")
                      : tr("Thêm ảnh bằng chứng", "Add proof photo")
                  }
                  onPress={() => a.run(async () => setPhoto(await pickPhoto()))}
                />
                {Platform.OS !== "web" && (
                  <Button
                    secondary
                    icon="camera"
                    title={tr("Chụp bằng chứng", "Take photo")}
                    onPress={() =>
                      a.run(async () => setPhoto(await pickPhoto(true)))
                    }
                  />
                )}
              </View>
              <Button
                title={
                  a.busy
                    ? tr("Đang gửi…", "Submitting…")
                    : claimId
                      ? tr(
                          "Thử tải ảnh và mở yêu cầu",
                          "Retry photo & open claim",
                        )
                      : isLost
                        ? tr("Tôi nhặt được đồ này", "I found this item")
                        : tr("Gửi yêu cầu nhận đồ", "Submit claim")
                }
                icon="send"
                loading={a.busy}
                disabled={a.busy || evidence.trim().length < 10}
                onPress={() => a.run(submit)}
              />
              {Boolean(claimId) && (
                <Button
                  title={tr("Mở yêu cầu đã lưu", "Open saved claim")}
                  secondary
                  onPress={() =>
                    router.push({
                      pathname: "/claim/[id]",
                      params: { id: claimId },
                    })
                  }
                />
              )}
            </Card>
          </FadeInView>
        )}
    </View>
  );

  const sideColumn = (
    <View style={{ gap: space.lg }}>
      <FadeInView delay={60} duration={280}>
        <Card>
          <View style={[s.row, { justifyContent: "space-between" }]}>
            <View style={s.row}>
              <Icon name="sparkles" size={16} color={colors.emerald} />
              <Text accessibilityRole="header" aria-level={2} style={s.h2}>
                {tr("Tin có thể liên quan", "Related reports")}
              </Text>
            </View>
          </View>
          <Text style={s.muted}>
            {report.ai_status === "pending"
              ? tr(
                  "AI đang xử lý ở nền. Bạn vẫn có thể tìm bằng từ khóa.",
                  "AI is processing in the background. Keyword search remains available.",
                )
              : stateLabel(report.ai_status)}{" "}
            ·{" "}
            {tr(
              "Gợi ý không xác nhận quyền sở hữu.",
              "Suggestions do not confirm ownership.",
            )}
          </Text>
          <Button
            secondary
            icon="refresh"
            title={tr("Cập nhật gợi ý", "Refresh suggestions")}
            disabled={a.busy}
            onPress={() => a.run(load)}
          />
          <ReportList reports={matches} compact />
          {!matches.length && (
            <Text style={s.muted}>
              {tr("Chưa có gợi ý phù hợp.", "No matching suggestions yet.")}
            </Text>
          )}
        </Card>
      </FadeInView>

      {claims.length > 0 && (
        <FadeInView delay={100} duration={280}>
          <Card>
            <View style={s.row}>
              <Icon name="handshake" size={16} color={colors.ink} />
              <Text accessibilityRole="header" aria-level={2} style={s.h2}>
                {isLost
                  ? tr("Kết nối trả đồ", "Return connections")
                  : tr("Yêu cầu nhận đồ", "Claims")}{" "}
                ({claims.length})
              </Text>
            </View>
            <View style={{ gap: space.sm }}>
              {claims.map((c) => (
                <Link
                  key={c.id}
                  href={{ pathname: "/claim/[id]", params: { id: c.id } }}
                  asChild
                >
                  <Pressable
                    accessibilityRole="link"
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: space.md,
                      borderRadius: radius.control,
                      backgroundColor: colors.surface,
                      borderWidth: 1,
                      borderColor: colors.line,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 14,
                        fontWeight: "600",
                        color: colors.ink,
                        flex: 1,
                      }}
                    >
                      {stateLabel(claimStatusKey(c))} · #{c.id.slice(0, 8)}
                    </Text>
                    <Icon name="chevronRight" size={16} color={colors.muted} />
                  </Pressable>
                </Link>
              ))}
            </View>
          </Card>
        </FadeInView>
      )}

      <FadeInView delay={140} duration={280}>
        <Card>
          <Text accessibilityRole="header" aria-level={2} style={s.h2}>
            {tr("Báo cáo nội dung", "Report content")}
          </Text>
          <Field
            label={tr("Lý do báo cáo", "Reason for report")}
            multiline
            maxLength={2000}
            value={abuse}
            onChangeText={setAbuse}
          />
          <Button
            secondary
            title={tr("Gửi quản trị viên", "Send to administrators")}
            disabled={a.busy || abuse.trim().length < 10}
            onPress={() =>
              a.run(async () => {
                await rpc("report_abuse", {
                  p_report_id: id,
                  p_reason: abuse,
                });
                setAbuse("");
                setNotice(
                  tr(
                    "Đã gửi báo cáo cho quản trị viên.",
                    "Report sent to administrators.",
                  ),
                );
              })
            }
          />
        </Card>
      </FadeInView>
    </View>
  );

  return (
    <View
      style={{
        flexDirection: isDesktop ? "row" : "column",
        alignItems: isDesktop ? "flex-start" : "stretch",
        gap: space.xl,
      }}
    >
      <View style={isDesktop ? { flex: 1.5, minWidth: 0 } : { width: "100%" }}>
        {mainColumn}
      </View>
      <View
        style={isDesktop ? { width: 390, flexShrink: 0 } : { width: "100%" }}
      >
        {sideColumn}
      </View>
    </View>
  );
}
