import { useState, useEffect } from "react";
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as Crypto from "expo-crypto";
import {
  api,
  categories,
  rpc,
  supabase,
  unwrap,
  type Report,
  type Media,
} from "../../src/client";
import { Icon } from "../../src/icons";
import {
  appendPhoto,
  pickPhoto,
  uploadPhoto,
  type PickedPhoto,
} from "../../src/photos";
import { blurPhotoBandOnWeb, detectSensitiveText } from "../../src/privacy";
import { breakpoints, radius, space, useTheme } from "../../src/theme";
import { FadeInView } from "../../src/motion";
import {
  DateTimeFields,
  Button,
  Card,
  Chips,
  ErrorText,
  Field,
  Gate,
  Page,
  PrivatePhoto,
  useAction,
  useI18n,
  useStyles,
} from "../../src/ui";

type PhotoAnalysis = {
  suggested_category: string;
  suggested_tags: string[];
  sensitive_document: boolean;
  quality_notice: string | null;
  notice: string;
};

export default function Editor() {
  const { tr } = useI18n();
  return (
    <Page
      title={tr("Đăng tin để kết nối", "Post a Report")}
      subtitle={tr(
        "Mô tả rõ đồ vật và nơi mất hoặc nhặt được để mọi người dễ nhận ra.",
        "Clearly describe the item and where it was lost or found.",
      )}
      wide
    >
      <Gate>
        <Form />
      </Gate>
    </Page>
  );
}

function Form() {
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const { colors } = useTheme();
  const { tr, categoryOptions, categoryLabel } = useI18n();
  const s = useStyles();
  const { width } = useWindowDimensions();
  const isDesktop = width >= breakpoints.desktop;

  const [id] = useState(() => edit || Crypto.randomUUID());
  const [loaded, setLoaded] = useState(!edit);
  const [kind, setKind] = useState("LOST"),
    [title, setTitle] = useState(""),
    [description, setDescription] = useState(""),
    [category, setCategory] = useState("other"),
    [categoryTouched, setCategoryTouched] = useState(Boolean(edit)),
    [area, setArea] = useState("TP.HCM"),
    [date, setDate] = useState(new Date().toISOString()),
    [photos, setPhotos] = useState<PickedPhoto[]>([]),
    [existing, setExisting] = useState<Media[]>([]),
    [saved, setSaved] = useState(false),
    [notice, setNotice] = useState(""),
    [analyzing, setAnalyzing] = useState(false),
    [analysis, setAnalysis] = useState<PhotoAnalysis | null>(null);
  const a = useAction();

  async function loadReport() {
    if (!edit) return;
    const r = unwrap(
      await supabase.from("reports").select("*").eq("id", edit).single(),
    ) as Report;
    setKind(r.kind);
    setTitle(r.title);
    setDescription(r.description);
    setCategory(r.category);
    setCategoryTouched(true);
    setArea(r.area);
    setDate(r.occurred_at);
    setExisting(
      unwrap(await supabase.from("media").select("*").eq("report_id", edit)),
    );
    setLoaded(true);
  }

  useEffect(() => {
    if (edit) void a.run(loadReport);
  }, [edit]);

  async function analyzeSelectedPhoto(picked: PickedPhoto) {
    setAnalyzing(true);
    try {
      const form = new FormData();
      await appendPhoto(form, "photo", picked);
      const res = await api("/analyze-photo", { method: "POST", body: form });
      const data = (await res.json()) as PhotoAnalysis;
      setAnalysis(data);
      if (
        !categoryTouched &&
        data.suggested_category &&
        data.suggested_category in categories
      ) {
        setCategory(data.suggested_category);
      }
    } catch {
      // Non-blocking: manual entry stays fully usable if AI service is unavailable.
    } finally {
      setAnalyzing(false);
    }
  }

  async function save() {
    if (!title.trim() || description.trim().length < 10)
      throw new Error("Nhập tiêu đề và mô tả ít nhất 10 ký tự");
    const at = new Date(date);
    if (!Number.isFinite(at.getTime()))
      throw new Error("Thời gian không hợp lệ");
    if (!saved) {
      await rpc("save_report", {
        p_id: id,
        p_kind: kind,
        p_title: title,
        p_description: description,
        p_category: category,
        p_area: area,
        p_occurred_at: at.toISOString(),
      });
      setSaved(true);
      setNotice("Tin đã lưu. Đang tải ảnh…");
    }
    let remaining = [...photos];
    while (remaining.length) {
      await uploadPhoto(remaining[0], { report_id: id });
      remaining = remaining.slice(1);
      setPhotos([...remaining]);
    }
    router.replace({ pathname: "/report/[id]", params: { id } });
  }

  async function add(camera = false) {
    if (existing.length + photos.length >= 3)
      throw new Error("Mỗi tin có tối đa ba ảnh");
    const p = await pickPhoto(camera);
    if (p) {
      const nextPhotos = [...photos, p];
      setPhotos(nextPhotos);
      if (nextPhotos.length === 1 && !analysis) {
        void analyzeSelectedPhoto(p);
      }
    }
  }

  async function redactPhoto(index: number, band: "top" | "center" | "bottom") {
    const target = photos[index];
    if (!target) return;
    const redactedUri = await blurPhotoBandOnWeb(target.uri, band);
    setPhotos(
      photos.map((item, i) =>
        i === index ? { ...item, uri: redactedUri, file: undefined } : item,
      ),
    );
  }

  function appendTagToDescription(tag: string) {
    if (saved) return;
    setDescription((prev) => {
      const trimmed = prev.trim();
      if (trimmed.toLowerCase().includes(tag.toLowerCase())) return prev;
      return trimmed ? `${trimmed}, ${tag}` : tag;
    });
  }

  const sensitiveWarnings = detectSensitiveText(`${title} ${description}`);
  const showDocPrivacyHint =
    Boolean(analysis?.sensitive_document) || category === "documents";

  if (!loaded)
    return (
      <Card>
        <ErrorText error={a.error} />
        {a.error ? (
          <Button
            title="Thử tải lại tin"
            secondary
            onPress={() => a.run(loadReport)}
          />
        ) : (
          <View style={s.row}>
            <ActivityIndicator
              color={colors.green}
              accessibilityLabel="Đang tải tin để chỉnh sửa"
            />
            <Text style={s.muted}>Đang tải tin để chỉnh sửa…</Text>
          </View>
        )}
      </Card>
    );

  const infoCard = (
    <Card>
      <Text accessibilityRole="header" aria-level={2} style={s.h2}>
        {tr("Thông tin đồ vật", "Item Information")}
      </Text>
      <Text style={s.muted}>
        {tr(
          "Không đưa đặc điểm bí mật dùng để chứng minh sở hữu vào mô tả công khai.",
          "Do not include secret verification details in the public description.",
        )}
      </Text>
      <Chips
        value={kind}
        options={{
          LOST: tr("Tôi mất đồ", "I lost an item"),
          FOUND: tr("Tôi nhặt được", "I found an item"),
        }}
        onChange={(v) => {
          if (!saved) setKind(v);
        }}
      />
      <Field
        placeholder={tr(
          "Ví nâu thất lạc gần trường học",
          "Brown leather wallet lost near campus",
        )}
        label={tr("Tiêu đề", "Title")}
        maxLength={120}
        value={title}
        editable={!saved}
        onChangeText={setTitle}
      />
      <Field
        placeholder={tr(
          "Màu sắc, chất liệu, hình dáng và những đặc điểm dễ nhận biết…",
          "Color, material, shape, and recognizable public traits…",
        )}
        label={tr("Mô tả đồ vật", "Description")}
        maxLength={3000}
        value={description}
        editable={!saved}
        onChangeText={setDescription}
        multiline
      />
      {Boolean(sensitiveWarnings.length) && (
        <View
          style={{
            backgroundColor: colors.amberSoft,
            borderRadius: radius.control,
            padding: space.md,
            gap: 4,
          }}
        >
          <Text style={[s.label, { color: colors.amber }]}>
            Lưu ý bảo mật thông tin công khai
          </Text>
          <Text style={[s.muted, { color: colors.amber }]}>
            Nội dung có thể chứa {sensitiveWarnings.join(", ")}. Nên ẩn bớt chữ
            số nhạy cảm và giữ lại để làm bằng chứng xác minh riêng.
          </Text>
        </View>
      )}
      <Text style={s.label}>{tr("Loại đồ vật", "Category")}</Text>
      <Chips
        value={category}
        options={categoryOptions}
        onChange={(v) => {
          if (!saved) {
            setCategory(v);
            setCategoryTouched(true);
          }
        }}
      />
      <Field
        label={tr("Khu vực (không cần địa chỉ nhà)", "Area (no street address needed)")}
        maxLength={120}
        value={area}
        editable={!saved}
        onChangeText={setArea}
      />
      <DateTimeFields
        label={tr("Thời điểm mất / nhặt", "Lost / found time")}
        value={date}
        onChange={setDate}
      />
    </Card>
  );

  const mediaCard = (
    <Card>
      <Text accessibilityRole="header" aria-level={2} style={s.h2}>
        {tr("Hình ảnh đồ vật", "Item Photos")}
      </Text>
      <Text style={s.muted}>
        {tr(
          "Tối đa 3 ảnh. Ưu tiên ảnh rõ nét, chụp đủ đồ vật. Chọn ảnh để AI tự gợi ý loại đồ vật và đặc điểm.",
          "Up to 3 clear photos. Select a photo for automatic AI category and trait suggestions.",
        )}
      </Text>
      {analyzing && (
        <View style={s.row}>
          <ActivityIndicator size="small" color={colors.green} />
          <Text style={s.muted}>
            {tr("AI đang phân tích ảnh để gợi ý…", "AI is analyzing photo…")}
          </Text>
        </View>
      )}
      {analysis && (
        <FadeInView duration={240}>
          <View
            style={{
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.line,
            borderRadius: radius.control,
            padding: space.md,
            gap: space.sm,
          }}
        >
          <View style={s.row}>
            <Icon name="sparkles" size={15} color={colors.emerald} />
            <Text style={[s.label, { color: colors.ink }]}>
              {tr("Gợi ý từ ảnh:", "Suggested from photo:")}{" "}
              {categoryLabel(analysis.suggested_category)}
            </Text>
          </View>
            {Boolean(analysis.suggested_tags.length) && (
              <View style={{ gap: 6 }}>
                <Text style={s.muted}>
                  Bấm vào thẻ để chèn nhanh vào mô tả:
                </Text>
                <View style={s.row}>
                  {analysis.suggested_tags.map((tag) => (
                    <Pressable
                      key={tag}
                      accessibilityRole="button"
                      accessibilityLabel={`Chèn ${tag}`}
                      onPress={() => appendTagToDescription(tag)}
                      style={({ pressed }) => ({
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: radius.sm,
                        backgroundColor: pressed
                          ? colors.surfaceHover
                          : colors.card,
                        borderWidth: 1,
                        borderColor: colors.line,
                      })}
                    >
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: "600",
                          color: colors.ink,
                        }}
                      >
                        + {tag}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}
            {Boolean(analysis.quality_notice) && (
              <Text style={[s.muted, { color: colors.amber }]}>
                {analysis.quality_notice}
              </Text>
            )}
          </View>
        </FadeInView>
      )}
      {showDocPrivacyHint && Boolean(photos.length) && (
        <View
          style={{
            backgroundColor: colors.amberSoft,
            borderRadius: radius.control,
            padding: space.md,
            gap: 6,
          }}
        >
          <View style={s.row}>
            <Icon name="shield" size={16} color={colors.amber} />
            <Text style={[s.label, { color: colors.amber }]}>
              Bảo vệ thông tin trên giấy tờ / thẻ
            </Text>
          </View>
          <Text style={[s.muted, { color: colors.amber }]}>
            Hãy che mờ số CCCD, mã thẻ hoặc mã QR trên ảnh công khai trước khi
            lưu để tránh lộ thông tin cá nhân và chống nhận vơ.
          </Text>
        </View>
      )}
      <View style={s.row}>
        {existing.map((m) => (
          <View key={m.id} style={{ gap: 8 }}>
            <PrivatePhoto id={m.id} />
            <Button
              secondary
              title="Xóa ảnh"
              disabled={a.busy || saved}
              onPress={() =>
                a.run(async () => {
                  await api(`/media/${m.id}`, { method: "DELETE" });
                  setExisting(existing.filter((x) => x.id !== m.id));
                })
              }
            />
          </View>
        ))}
        {photos.map((p, i) => (
          <View key={`${p.uri.slice(0, 48)}-${i}`} style={{ gap: 8 }}>
            <Image source={{ uri: p.uri }} style={s.photo} />
            {Platform.OS === "web" && showDocPrivacyHint && !saved && (
              <View style={s.row}>
                <Button
                  title="Che mờ giữa ảnh"
                  secondary
                  disabled={a.busy}
                  onPress={() => a.run(() => redactPhoto(i, "center"))}
                />
                <Button
                  title="Che mờ phần dưới"
                  secondary
                  disabled={a.busy}
                  onPress={() => a.run(() => redactPhoto(i, "bottom"))}
                />
              </View>
            )}
            <Button
              title="Bỏ ảnh"
              secondary
              disabled={a.busy}
              onPress={() => setPhotos(photos.filter((_, j) => i !== j))}
            />
          </View>
        ))}
      </View>
      <View style={s.row}>
        <Button
          secondary
          title={tr("Chọn ảnh (tối đa 3)", "Select photo (max 3)")}
          icon="image"
          disabled={a.busy}
          onPress={() => a.run(() => add())}
        />
        {Platform.OS !== "web" && (
          <Button
            secondary
            title={tr("Chụp ảnh", "Take photo")}
            icon="camera"
            disabled={a.busy}
            onPress={() => a.run(() => add(true))}
          />
        )}
      </View>
      <View style={s.separator} />
      {Boolean(notice) && <Text style={s.text}>{notice}</Text>}
      <ErrorText error={a.error} />
      <Button
        loading={a.busy}
        icon="check"
        fullWidth
        title={
          a.busy
            ? tr("Đang lưu…", "Saving…")
            : saved
              ? tr("Thử tải tiếp ảnh", "Retry uploading photos")
              : tr("Lưu tin", "Publish report")
        }
        disabled={a.busy}
        onPress={() => a.run(save)}
      />
      {saved && (
        <Button
          secondary
          fullWidth
          title={tr("Xem tin đã lưu", "View saved report")}
          onPress={() =>
            router.replace({ pathname: "/report/[id]", params: { id } })
          }
        />
      )}
    </Card>
  );

  return (
    <FadeInView
      duration={280}
      style={{
        flexDirection: isDesktop ? "row" : "column",
        alignItems: isDesktop ? "flex-start" : "stretch",
        gap: space.xl,
      }}
    >
      <View style={isDesktop ? { flex: 1.35, minWidth: 0 } : { width: "100%" }}>
        {infoCard}
      </View>
      <View
        style={isDesktop ? { width: 420, flexShrink: 0 } : { width: "100%" }}
      >
        {mediaCard}
      </View>
    </FadeInView>
  );
}
