import { useCallback, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import {
  Link,
  useFocusEffect,
  useLocalSearchParams,
  router,
} from "expo-router";
import * as Crypto from "expo-crypto";
import {
  rpc,
  supabase,
  unwrap,
  categories,
  states,
  type Claim,
  type Media,
  type Report,
} from "../../src/client";
import { useSession } from "../../src/session";
import { pickPhoto, uploadPhoto, type PickedPhoto } from "../../src/photos";
import { verificationHints } from "../../src/privacy";
import { colors, radius } from "../../src/theme";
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
  styles,
  useAction,
} from "../../src/ui";
export default function Detail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <Page title="Chi tiết tin đăng">
      <Gate>
        <Content id={id} />
      </Gate>
    </Page>
  );
}
function Content({ id }: { id: string }) {
  const { session } = useSession();
  const [report, setReport] = useState<Report | null>(null),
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
    [notice, setNotice] = useState("");
  const a = useAction();
  async function load() {
    const r = unwrap(
      await supabase.from("reports").select("*").eq("id", id).single(),
    ) as Report;
    setReport(r);
    setMedia(
      unwrap(await supabase.from("media").select("*").eq("report_id", id)),
    );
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
        p_lost_report_id: lostId || null,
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
  if (!report)
    return (
      <Card>
        <ErrorText error={a.error} />
        <Text style={styles.text}>Đang tải tin…</Text>
      </Card>
    );
  const owner = report.owner_id === session!.user.id;
  const hints = verificationHints(report.category);
  return (
    <>
      <Card>
        <View style={styles.row}>
          <Text style={styles.pill}>
            {report.kind === "LOST" ? "Mất đồ" : "Nhặt được"}
          </Text>
          <Text style={styles.muted}>
            {states[report.status]}
            {report.hidden ? " · Đang ẩn" : ""}
          </Text>
        </View>
        <Text accessibilityRole="header" aria-level={2} style={styles.title}>
          {report.title}
        </Text>
        <Text style={styles.text}>{report.description}</Text>
        <Text style={styles.muted}>
          {categories[report.category]} · {report.area} ·{" "}
          {new Date(report.occurred_at).toLocaleString("vi-VN")}
        </Text>
        <View style={styles.row}>
          {media.map((m) => (
            <PrivatePhoto id={m.id} key={m.id} />
          ))}
        </View>
        {owner && report.status === "open" && (
          <View style={styles.row}>
            <Link
              href={{ pathname: "/report/new", params: { edit: id } }}
              asChild
            >
              <Button title="Sửa tin" secondary onPress={() => {}} />
            </Link>
            <Button
              title="Lưu trữ tin"
              secondary
              disabled={a.busy}
              onPress={() =>
                a.run(async () => {
                  await rpc("archive_report", { p_report_id: id });
                  await load();
                })
              }
            />
          </View>
        )}
        <ErrorText error={a.error} />
        {Boolean(notice) && <Text style={styles.text}>{notice}</Text>}
      </Card>
      <Card>
        <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
          Tin có thể liên quan
        </Text>
        <Text style={styles.muted}>
          {report.ai_status === "pending"
            ? "AI đang xử lý ở nền. Bạn vẫn có thể tìm bằng từ khóa."
            : states[report.ai_status]}{" "}
          · Gợi ý không xác nhận quyền sở hữu.
        </Text>
        <Button
          secondary
          title="Cập nhật gợi ý"
          disabled={a.busy}
          onPress={() => a.run(load)}
        />
        <ReportList reports={matches} compact />
        {!matches.length && (
          <Text style={styles.muted}>Chưa có gợi ý phù hợp.</Text>
        )}
      </Card>
      {report.kind === "FOUND" &&
        report.status === "open" &&
        !owner &&
        !claims.some((c) =>
          ["pending", "approved", "disputed", "completed"].includes(c.status),
        ) && (
          <Card>
            <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
              Đây có thể là đồ của bạn?
            </Text>
            <View style={{ gap: 6 }}>
              <Text style={styles.muted}>
                Gợi ý thông tin nên mô tả cho nhóm{" "}
                {categories[report.category] || "Đồ vật"} (bấm để chèn nhanh):
              </Text>
              <View style={styles.row}>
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
                      paddingHorizontal: 12,
                      paddingVertical: 6,
                      borderRadius: radius.pill,
                      backgroundColor: pressed
                        ? colors.surfaceHover
                        : colors.greenSoft,
                    })}
                  >
                    <Text
                      style={{
                        fontSize: 12.5,
                        fontWeight: "600",
                        color: colors.green,
                      }}
                    >
                      + {h.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
            <Field
              label="Bằng chứng sở hữu riêng"
              placeholder="Đặc điểm chỉ chủ sở hữu biết, vật bên trong, dấu riêng…"
              multiline
              maxLength={3000}
              value={evidence}
              onChangeText={setEvidence}
              editable={!claimId}
            />
            <Text style={styles.muted}>
              Chỉ bạn và người đăng tin nhặt được đọc phần này.
            </Text>
            <Text style={styles.muted}>
              Liên kết tin mất của bạn (tùy chọn)
            </Text>
            <Chips
              value={lostId}
              onChange={setLostId}
              options={{
                "": "Không liên kết",
                ...Object.fromEntries(lost.map((r) => [r.id, r.title])),
              }}
            />
            <View style={styles.row}>
              <Button
                secondary
                title={photo ? "Đổi ảnh bằng chứng" : "Thêm ảnh bằng chứng"}
                onPress={() => a.run(async () => setPhoto(await pickPhoto()))}
              />
              {Platform.OS !== "web" && (
                <Button
                  secondary
                  title="Chụp bằng chứng"
                  onPress={() =>
                    a.run(async () => setPhoto(await pickPhoto(true)))
                  }
                />
              )}
            </View>
            <Button
              title={
                a.busy
                  ? "Đang gửi…"
                  : claimId
                    ? "Thử tải ảnh và mở yêu cầu"
                    : "Gửi yêu cầu nhận đồ"
              }
              disabled={a.busy || evidence.trim().length < 10}
              onPress={() => a.run(submit)}
            />
            {Boolean(claimId) && (
              <Button
                title="Mở yêu cầu đã lưu"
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
        )}
      {claims.length > 0 && (
        <Card>
          <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
            Yêu cầu nhận đồ
          </Text>
          {claims.map((c) => (
            <Link
              key={c.id}
              href={{ pathname: "/claim/[id]", params: { id: c.id } }}
              style={styles.text}
            >
              {states[c.status]} · {c.id.slice(0, 8)} →
            </Link>
          ))}
        </Card>
      )}
      <Card>
        <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
          Báo cáo nội dung
        </Text>
        <Field
          label="Lý do báo cáo"
          multiline
          maxLength={2000}
          value={abuse}
          onChangeText={setAbuse}
        />
        <Button
          secondary
          title="Gửi quản trị viên"
          disabled={a.busy || abuse.trim().length < 10}
          onPress={() =>
            a.run(async () => {
              await rpc("report_abuse", { p_report_id: id, p_reason: abuse });
              setAbuse("");
              setNotice("Đã gửi báo cáo cho quản trị viên.");
            })
          }
        />
      </Card>
    </>
  );
}
