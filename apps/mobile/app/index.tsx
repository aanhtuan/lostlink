import { useCallback, useState } from "react";
import { Image, Text, View, useWindowDimensions } from "react-native";
import { Link, useFocusEffect } from "expo-router";
import { api, categories, supabase, unwrap, type Report } from "../src/client";
import { useSession } from "../src/session";
import { Icon } from "../src/icons";
import { colors, space, radius, breakpoints } from "../src/theme";
import { appendPhoto, pickPhoto, type PickedPhoto } from "../src/photos";
import {
  Button,
  Card,
  Chips,
  EmptyState,
  ErrorText,
  Field,
  Gate,
  Page,
  ReportList,
  styles,
  useAction,
} from "../src/ui";
export default function Home() {
  return (
    <Page
      title="Đồ thất lạc, kết nối lại."
      subtitle="Tìm món đồ bạn bỏ quên. Giúp một người nhận lại thứ quan trọng."
    >
      <Gate>
        <Discovery />
      </Gate>
    </Page>
  );
}
function Discovery() {
  const { session } = useSession();
  const { width } = useWindowDimensions();
  const compact = width < breakpoints.tablet;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [rows, setRows] = useState<Report[]>([]),
    [text, setText] = useState(""),
    [kind, setKind] = useState(""),
    [category, setCategory] = useState(""),
    [area, setArea] = useState(""),
    [mine, setMine] = useState(false),
    [photo, setPhoto] = useState<PickedPhoto | null>(null),
    [notice, setNotice] = useState("");
  const a = useAction();
  async function load(clear = false) {
    let q = supabase
      .from("reports")
      .select(
        "id,title,kind,category,area,status,owner_id,occurred_at,ai_status,hidden",
      )
      .order("created_at", { ascending: false })
      .limit(50);
    if (mine) q = q.eq("owner_id", session!.user.id);
    else q = q.eq("status", "open").eq("hidden", false);
    if (!clear && kind) q = q.eq("kind", kind);
    if (!clear && category) q = q.eq("category", category);
    if (!clear && area.trim()) q = q.ilike("area", `%${area.trim()}%`);
    if (!clear && text.trim())
      q = q.textSearch("search_document", text.trim(), {
        type: "websearch",
        config: "simple",
      });
    setRows(unwrap(await q) as Report[]);
    setNotice("Kết quả từ khóa và bộ lọc");
  }
  useFocusEffect(
    useCallback(() => {
      a.run(() => load());
    }, [session?.user.id, mine]),
  );
  async function semantic() {
    const f = new FormData();
    f.append("text", text);
    if (kind) f.append("kind", kind);
    if (category) f.append("category", category);
    if (area) f.append("area", area);
    if (photo) await appendPhoto(f, "photo", photo);
    const data = await (
      await api("/search", { method: "POST", body: f })
    ).json();
    setRows(data.results);
    setNotice(data.notice);
  }
  async function resetFilters() {
    setText("");
    setKind("");
    setCategory("");
    setArea("");
    setPhoto(null);
    await load(true);
  }
  const filterCount = Number(Boolean(category)) + Number(Boolean(area.trim()));
  return (
    <>
      <View style={[styles.row, { justifyContent: "space-between" }]}>
        <View style={styles.row}>
          <Icon name="pin" size={18} color={colors.muted} />
          <Text style={styles.muted}>TP.HCM · Khu vực demo</Text>
        </View>
        <Link href="/report/new" asChild>
          <Button title="Đăng tin" icon="plus" onPress={() => {}} />
        </Link>
      </View>
      <Card>
        <Chips
          value={kind}
          onChange={setKind}
          options={{ "": "Tất cả", LOST: "Mất đồ", FOUND: "Nhặt được" }}
        />
        <View
          style={{
            flexDirection: compact ? "column" : "row",
            gap: space.lg,
            alignItems: "flex-start",
          }}
        >
          <View style={{ flex: 1, width: "100%", minWidth: 0 }}>
            <Field
              label="Bạn đang tìm gì?"
              placeholder="Ví màu nâu, chìa khóa, điện thoại…"
              value={text}
              onChangeText={setText}
              returnKeyType="search"
              onSubmitEditing={() => {
                void a.run(() => load());
              }}
            />
          </View>
          {!compact && (
            <View style={{ width: "30%" }}>
              <Field
                label="Khu vực"
                placeholder="TP.HCM hoặc tên phường"
                value={area}
                onChangeText={setArea}
              />
            </View>
          )}
        </View>
        <View style={[styles.row, { gap: space.sm }]}>
          <Button
            title="Tìm từ khóa"
            icon="search"
            disabled={a.busy}
            onPress={() => a.run(() => load())}
          />
          <Button
            title="Tìm bằng AI"
            icon="sparkles"
            secondary
            disabled={a.busy || (!text.trim() && !photo)}
            onPress={() => a.run(semantic)}
          />
          <Button
            title={photo ? "Đổi ảnh tìm kiếm" : "Chọn ảnh tìm kiếm"}
            icon="image"
            secondary
            disabled={a.busy}
            onPress={() => a.run(async () => setPhoto(await pickPhoto()))}
          />
          {compact && (
            <Button
              title={`Bộ lọc${filterCount ? ` (${filterCount})` : ""}`}
              icon="filters"
              secondary
              onPress={() => setFiltersOpen(!filtersOpen)}
            />
          )}
        </View>
        {photo && (
          <View
            style={[
              styles.row,
              {
                backgroundColor: colors.bg,
                borderRadius: radius.control,
                padding: space.md,
              },
            ]}
          >
            <Image
              source={{ uri: photo.uri }}
              accessibilityLabel="Ảnh dùng để tìm kiếm"
              style={{ width: 64, height: 64, borderRadius: radius.control }}
            />
            <View style={{ flex: 1, minWidth: 80, gap: space.xs }}>
              <Text style={styles.label}>Tìm bằng ảnh này</Text>
              <Text style={styles.muted}>
                Có thể thêm mô tả để thu hẹp kết quả.
              </Text>
            </View>
            <Button
              title="Bỏ ảnh tìm kiếm"
              icon="close"
              secondary
              onPress={() => setPhoto(null)}
            />
          </View>
        )}
        {(!compact || filtersOpen) && (
          <View style={{ gap: space.md }}>
            <View style={styles.separator} />
            <Text style={styles.label}>Loại đồ vật</Text>
            <Chips
              value={category}
              onChange={setCategory}
              options={{ "": "Mọi loại", ...categories }}
            />
            {compact && (
              <Field
                label="Khu vực"
                placeholder="TP.HCM hoặc tên phường"
                value={area}
                onChangeText={setArea}
              />
            )}
          </View>
        )}
        <View
          style={{
            flexDirection: "row",
            gap: space.sm,
            alignItems: "flex-start",
          }}
        >
          <Icon name="sparkles" size={17} color={colors.green} />
          <Text style={[styles.muted, { flex: 1 }]}>
            AI gợi ý tin liên quan, không xác nhận chủ sở hữu. Bạn luôn có thể
            tìm bằng từ khóa khi AI tạm ngừng.
          </Text>
        </View>
        <ErrorText error={a.error} />
      </Card>
      <View
        style={[
          styles.row,
          { justifyContent: "space-between", marginTop: space.sm },
        ]}
      >
        <View style={{ gap: space.xs }}>
          <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
            {mine ? "Tin bạn đã đăng" : "Khám phá tin đăng"}
          </Text>
          <Text style={styles.muted}>
            {a.busy ? "Đang tìm…" : `${rows.length} tin hiển thị`}
          </Text>
        </View>
        <Button
          secondary
          icon={mine ? "search" : "user"}
          title={mine ? "Xem tất cả tin" : "Tin của tôi"}
          onPress={() => setMine(!mine)}
        />
      </View>
      {Boolean(notice) && (
        <Text accessibilityLiveRegion="polite" style={styles.muted}>
          {notice}
        </Text>
      )}
      {a.busy ? (
        <View accessibilityLabel="Đang tải kết quả" style={{ gap: space.lg }}>
          {[0, 1].map((i) => (
            <View
              key={i}
              style={{
                minHeight: 120,
                borderRadius: radius.card,
                backgroundColor: colors.greenSoft,
              }}
            />
          ))}
        </View>
      ) : !rows.length ? (
        <Card>
          <EmptyState
            title={
              mine ? "Bạn chưa có tin phù hợp" : "Chưa tìm thấy tin phù hợp"
            }
            description="Thử một mô tả khác, bớt bộ lọc hoặc đăng tin để mọi người cùng giúp tìm."
            action={
              <Button
                title="Xóa bộ lọc và tìm lại"
                icon="search"
                secondary
                onPress={() => a.run(resetFilters)}
              />
            }
          />
        </Card>
      ) : (
        <ReportList reports={rows} />
      )}
    </>
  );
}
