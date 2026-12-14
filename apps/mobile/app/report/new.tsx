import { useState, useEffect } from "react";
import {
  ActivityIndicator,
  Image,
  Platform,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as Crypto from "expo-crypto";
import {
  api,
  categories,
  isMockMode,
  rpc,
  supabase,
  unwrap,
  type Report,
  type Media,
} from "../../src/client";
import { FoundPinField } from "../../src/FoundPinField";
import { isDaNangArea, type MapPoint } from "../../src/journeyGeo";
import { Icon } from "../../src/icons";
import {
  appendPhoto,
  pickPhoto,
  uploadPhoto,
  type PickedPhoto,
} from "../../src/photos";
import { detectSensitiveText } from "../../src/privacy";
import { PhotoPrivacyEditor } from "../../src/PhotoPrivacyEditor";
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
};
type AnalysisResult = {
  photo: PickedPhoto;
  data: PhotoAnalysis | null;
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
    [area, setArea] = useState("Đà Nẵng"),
    [pin, setPin] = useState<MapPoint | null>(null),
    [hadPin, setHadPin] = useState(false),
    [date, setDate] = useState(new Date().toISOString()),
    [photos, setPhotos] = useState<PickedPhoto[]>([]),
    [existing, setExisting] = useState<Media[]>([]),
    [photoReview, setPhotoReview] = useState<Record<string, "checked" | "masked">>({}),
    [reviewingId, setReviewingId] = useState<string>(),
    [saved, setSaved] = useState(false),
    [notice, setNotice] = useState(""),
    [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null),
    [appliedPhoto, setAppliedPhoto] = useState<PickedPhoto>();
  const a = useAction();
  const reviewPhoto = photos.find((photo) => photo.id === reviewingId);
  const pendingReview = photos.some((photo) => !photoReview[photo.id]);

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
    if (r.kind === "FOUND") {
      let pins: MapPoint[];
      if (isMockMode) {
        pins = await rpc<MapPoint[]>("my_found_pin", { p_report_id: id });
      } else {
        const result = await supabase.rpc("my_found_pin", { p_report_id: id });
        if (result.error && result.error.code !== "PGRST202") throw new Error(result.error.message);
        pins = (result.data as MapPoint[] | null) ?? [];
      }
      const point = pins[0] ?? null;
      setPin(point);
      setHadPin(Boolean(point));
    }
    setExisting(
      unwrap(await supabase.from("media").select("*").eq("report_id", edit)),
    );
    setLoaded(true);
  }

  useEffect(() => {
    if (edit) void a.run(loadReport);
  }, [edit]);

  const firstPhoto = photos[0];
  const photoToAnalyze = !saved && firstPhoto && photoReview[firstPhoto.id] ? firstPhoto : undefined;
  useEffect(() => {
    if (!photoToAnalyze) return;
    const photo = photoToAnalyze;
    const controller = new AbortController();

    async function analyze() {
      let data: PhotoAnalysis | null = null;
      try {
        const form = new FormData();
        await appendPhoto(form, "photo", photo);
        if (controller.signal.aborted) return;
        const res = await api("/analyze-photo", {
          method: "POST",
          body: form,
          signal: controller.signal,
        });
        data = (await res.json()) as PhotoAnalysis;
      } catch {
        // Manual entry stays available when analysis fails.
      }
      if (!controller.signal.aborted) setAnalysisResult({ photo, data });
    }

    void analyze();
    return () => controller.abort();
  }, [photoToAnalyze]);

  const currentResult =
    photoToAnalyze && analysisResult?.photo === photoToAnalyze
      ? analysisResult
      : null;
  const analysis = currentResult?.data;
  const canSuggest =
    analysis &&
    Object.hasOwn(categories, analysis.suggested_category) &&
    !analysis.sensitive_document &&
    category !== "documents" &&
    analysis.suggested_category !== "documents";
  const suggestedTags = canSuggest ? analysis.suggested_tags : [];
  const hasItemTag = suggestedTags.some((tag) => !tag.startsWith("Màu "));
  const suggestedTitle = hasItemTag
    ? suggestedTags.join(" · ")
    : canSuggest && analysis.suggested_category !== "other"
      ? [categoryLabel(analysis.suggested_category), ...suggestedTags].join(
          " · ",
        )
      : "";
  const canApply =
    canSuggest &&
    ((!categoryTouched && category !== analysis.suggested_category) ||
      (Boolean(suggestedTitle) && !title.trim()) ||
      (suggestedTags.length > 0 && !description.trim()));

  function applySuggestion() {
    if (!canSuggest || !canApply || saved) return;
    if (!categoryTouched) setCategory(analysis.suggested_category);
    if (suggestedTitle)
      setTitle((value) => (value.trim() ? value : suggestedTitle));
    if (suggestedTags.length > 0) {
      setDescription((value) =>
        value.trim()
          ? value
          : `${tr("Đặc điểm nhìn thấy trong ảnh", "Visible traits from photo")}: ${suggestedTags.join(", ")}.`,
      );
    }
    setAppliedPhoto(photoToAnalyze);
  }

  async function save() {
    if (!title.trim() || description.trim().length < 10)
      throw new Error("Nhập tiêu đề và mô tả ít nhất 10 ký tự");
    const at = new Date(date);
    if (!Number.isFinite(at.getTime()))
      throw new Error("Thời gian không hợp lệ");
    if (reviewPhoto || pendingReview)
      throw new Error(tr("Kiểm tra tất cả ảnh trước khi lưu.", "Review every photo before publishing."));
    if (!saved) {
      const payload = {
        p_id: id,
        p_kind: kind,
        p_title: title,
        p_description: description,
        p_category: category,
        p_area: area,
        p_occurred_at: at.toISOString(),
      };
      if (pin || hadPin) {
        await rpc("save_report_with_found_pin", {
          ...payload,
          p_lat: kind === "FOUND" ? pin?.lat ?? null : null,
          p_lng: kind === "FOUND" ? pin?.lng ?? null : null,
        });
      } else {
        await rpc("save_report", payload);
      }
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
      setPhotos((current) => [...current, p]);
      setReviewingId(p.id);
    }
  }

  const sensitiveWarnings = detectSensitiveText(`${title} ${description}`);
  const showDocPrivacyHint =
    Boolean(analysis?.sensitive_document) ||
    analysis?.suggested_category === "documents" ||
    category === "documents";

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
          if (!saved) {
            if (v !== kind) setPin(null);
            setKind(v);
          }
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
        label={tr(
          "Khu vực (không cần địa chỉ nhà)",
          "Area (no street address needed)",
        )}
        hint={tr(
          "Ví dụ: Duy Tân, Đà Nẵng. Ghi rõ tên thành phố để tin nhặt được xuất hiện trong Tìm theo hành trình.",
          "Example: Duy Tan, Da Nang. Include the city so found reports can appear in journey search.",
        )}
        maxLength={120}
        value={area}
        editable={!saved}
        onChangeText={(value) => {
          setArea(value);
          if (value !== area) setPin(null);
        }}
      />
      {kind === "FOUND" && isDaNangArea(area) && (
        <FoundPinField pin={pin} onChange={setPin} disabled={saved || a.busy} />
      )}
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
          "Tối đa 3 ảnh. Ưu tiên ảnh rõ nét, chụp đủ đồ vật. Kiểm tra ảnh đầu tiên để nhận gợi ý về đồ vật.",
          "Up to 3 clear photos. Review the first photo to get AI suggestions.",
        )}
      </Text>
      {photoToAnalyze && !currentResult && (
        <View style={s.row}>
          <ActivityIndicator size="small" color={colors.green} />
          <Text style={s.muted}>
            {tr("AI đang phân tích ảnh để gợi ý…", "AI is analyzing photo…")}
          </Text>
        </View>
      )}
      {currentResult && !analysis && (
        <Text style={s.muted}>
          {tr(
            "Chưa có gợi ý từ ảnh. Bạn vẫn có thể nhập và lưu tin.",
            "Photo suggestions are unavailable. You can still write and publish.",
          )}
        </Text>
      )}
      {analysis && (canSuggest || analysis.quality_notice) && (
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
            {canSuggest && (
              <>
                <View style={s.row}>
                  <Icon name="sparkles" size={15} color={colors.emerald} />
                  <Text style={[s.label, { color: colors.ink }]}>
                    {tr("Gợi ý từ ảnh:", "Suggested from photo:")}{" "}
                    {categoryLabel(analysis.suggested_category)}
                  </Text>
                </View>
                {suggestedTags.length > 0 && (
                  <Text style={s.muted}>{suggestedTags.join(" · ")}</Text>
                )}
                <Text style={s.muted}>
                  {tr(
                    "Chỉ điền phần bạn chưa nhập. Hãy kiểm tra lại trước khi lưu tin.",
                    "Fills only untouched fields. Check the draft before publishing.",
                  )}
                </Text>
                <Button
                  title={tr("Dùng gợi ý từ ảnh", "Use photo suggestions")}
                  secondary
                  disabled={a.busy || !canApply}
                  onPress={applySuggestion}
                />
                {appliedPhoto === photoToAnalyze && (
                  <Text accessibilityLiveRegion="polite" style={s.muted}>
                    {tr(
                      "Đã điền gợi ý vào bản nháp. Bạn có thể sửa trước khi lưu.",
                      "Suggestions added to the draft. You can edit before publishing.",
                    )}
                  </Text>
                )}
              </>
            )}
            {!!analysis.quality_notice && (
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
            Hãy che số CCCD, mã thẻ hoặc mã QR trước khi công khai ảnh.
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
          <View key={p.id} style={{ gap: 8 }}>
            <Image source={{ uri: p.uri }} style={s.photo} />
            <Text style={s.muted}>{photoReview[p.id] === "masked"
              ? tr("Đã che thông tin", "Private details masked")
              : photoReview[p.id] === "checked"
                ? tr("Đã kiểm tra ảnh", "Photo reviewed")
                : tr("Chưa kiểm tra ảnh", "Photo needs review")}</Text>
            <Button secondary title={tr(`Kiểm tra ảnh ${i + 1}`, `Review photo ${i + 1}`)}
              disabled={a.busy || Boolean(reviewPhoto) || saved}
              onPress={() => setReviewingId(p.id)} />
            <Button title={tr("Bỏ ảnh", "Remove photo")} secondary disabled={a.busy || Boolean(reviewPhoto)}
              onPress={() => setPhotos((current) => current.filter((item) => item.id !== p.id))} />
          </View>
        ))}
      </View>
      {reviewPhoto && (
        <PhotoPrivacyEditor key={reviewPhoto.id} photo={reviewPhoto}
          onClose={() => setReviewingId(undefined)}
          onConfirm={(photo, redacted) => {
            setPhotos((current) => current.map((p) => p.id === photo.id ? photo : p));
            setPhotoReview((current) => ({
              ...current, [photo.id]: redacted || current[photo.id] === "masked" ? "masked" : "checked",
            }));
            setReviewingId(undefined);
          }}
        />
      )}
      {!reviewPhoto && pendingReview && (
        <Text style={s.muted}>{tr("Kiểm tra các ảnh chưa duyệt để lưu tin.", "Review the remaining photos before publishing.")}</Text>
      )}
      <View style={s.row}>
        <Button
          secondary
          title={tr("Chọn ảnh (tối đa 3)", "Select photo (max 3)")}
          icon="image"
          disabled={a.busy || Boolean(reviewPhoto) || saved}
          onPress={() => a.run(() => add())}
        />
        {Platform.OS !== "web" && (
          <Button
            secondary
            title={tr("Chụp ảnh", "Take photo")}
            icon="camera"
            disabled={a.busy || Boolean(reviewPhoto) || saved}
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
        disabled={a.busy || Boolean(reviewPhoto) || pendingReview}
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
