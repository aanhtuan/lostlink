import { useState, useEffect } from "react";
import { ActivityIndicator, Image, Platform, Text, View } from "react-native";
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
import { pickPhoto, uploadPhoto, type PickedPhoto } from "../../src/photos";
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
  styles,
  useAction,
} from "../../src/ui";
export default function Editor() {
  return (
    <Page
      title="Đăng tin để kết nối"
      subtitle="Mô tả rõ đồ vật và nơi mất hoặc nhặt được để mọi người dễ nhận ra."
    >
      <Gate>
        <Form />
      </Gate>
    </Page>
  );
}
function Form() {
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const [id] = useState(() => edit || Crypto.randomUUID());
  const [loaded, setLoaded] = useState(!edit);
  const [kind, setKind] = useState("LOST"),
    [title, setTitle] = useState(""),
    [description, setDescription] = useState(""),
    [category, setCategory] = useState("other"),
    [area, setArea] = useState("TP.HCM"),
    [date, setDate] = useState(new Date().toISOString()),
    [photos, setPhotos] = useState<PickedPhoto[]>([]),
    [existing, setExisting] = useState<Media[]>([]),
    [saved, setSaved] = useState(false),
    [notice, setNotice] = useState("");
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
    // Remove each successful photo from the retry queue so failures do not duplicate uploads.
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
    if (p) setPhotos([...photos, p]);
  }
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
          <>
            <ActivityIndicator accessibilityLabel="Đang tải tin để chỉnh sửa" />
            <Text style={styles.muted}>Đang tải tin để chỉnh sửa…</Text>
          </>
        )}
      </Card>
    );
  return (
    <Card>
      <Text style={styles.muted}>
        Không đưa đặc điểm bí mật dùng để chứng minh sở hữu vào mô tả công khai.
      </Text>
      <Chips
        value={kind}
        options={{ LOST: "Tôi mất đồ", FOUND: "Tôi nhặt được" }}
        onChange={(v) => {
          if (!saved) setKind(v);
        }}
      />
      <Field
        placeholder="Ví nâu thất lạc gần trường học"
        label="Tiêu đề"
        maxLength={120}
        value={title}
        editable={!saved}
        onChangeText={setTitle}
      />
      <Field
        placeholder="Màu sắc, chất liệu, hình dáng và những đặc điểm dễ nhận biết…"
        label="Mô tả đồ vật"
        maxLength={3000}
        value={description}
        editable={!saved}
        onChangeText={setDescription}
        multiline
      />
      <Text style={styles.label}>Loại đồ vật</Text>
      <Chips
        value={category}
        options={categories}
        onChange={(v) => {
          if (!saved) setCategory(v);
        }}
      />
      <Field
        label="Khu vực (không cần địa chỉ nhà)"
        maxLength={120}
        value={area}
        editable={!saved}
        onChangeText={setArea}
      />
      <DateTimeFields
        label="Thời điểm mất / nhặt"
        value={date}
        onChange={setDate}
      />
      <View style={styles.separator} />
      <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
        Hình ảnh đồ vật
      </Text>
      <Text style={styles.muted}>
        Tối đa 3 ảnh. Ưu tiên ảnh rõ nét, chụp đủ đồ vật.
      </Text>
      <View style={styles.row}>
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
          <View key={p.uri} style={{ gap: 8 }}>
            <Image source={{ uri: p.uri }} style={styles.photo} />
            <Button
              title="Bỏ ảnh"
              secondary
              disabled={a.busy}
              onPress={() => setPhotos(photos.filter((_, j) => i !== j))}
            />
          </View>
        ))}
      </View>
      <View style={styles.row}>
        <Button
          secondary
          title="Chọn ảnh (tối đa 3)"
          icon="image"
          disabled={a.busy}
          onPress={() => a.run(() => add())}
        />
        {Platform.OS !== "web" && (
          <Button
            secondary
            title="Chụp ảnh"
            icon="camera"
            disabled={a.busy}
            onPress={() => a.run(() => add(true))}
          />
        )}
      </View>
      {Boolean(notice) && <Text style={styles.text}>{notice}</Text>}
      <ErrorText error={a.error} />
      <Button
        loading={a.busy}
        icon="check"
        title={a.busy ? "Đang lưu…" : saved ? "Thử tải tiếp ảnh" : "Lưu tin"}
        disabled={a.busy}
        onPress={() => a.run(save)}
      />
      {saved && (
        <Button
          secondary
          title="Xem tin đã lưu"
          onPress={() =>
            router.replace({ pathname: "/report/[id]", params: { id } })
          }
        />
      )}
    </Card>
  );
}
