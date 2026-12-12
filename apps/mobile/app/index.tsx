import { useCallback, useState } from "react";
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { useFocusEffect } from "expo-router";
import { api, categories, supabase, unwrap, type Report } from "../src/client";
import { useSession } from "../src/session";
import { Icon, type IconName } from "../src/icons";
import { colors, space, radius, breakpoints } from "../src/theme";
import { appendPhoto, pickPhoto, type PickedPhoto } from "../src/photos";
import {
  Button,
  Card,
  EmptyState,
  ErrorText,
  Field,
  Gate,
  Page,
  Pagination,
  ReportList,
  styles,
  useAction,
} from "../src/ui";

const PAGE_SIZE = 12;

const categoryItems: { key: string; label: string; icon: IconName }[] = [
  { key: "", label: "Mọi loại", icon: "sparkles" },
  { key: "electronics", label: categories.electronics, icon: "electronics" },
  { key: "documents", label: categories.documents, icon: "documents" },
  { key: "keys", label: categories.keys, icon: "keys" },
  { key: "bags", label: categories.bags, icon: "bags" },
  { key: "pets", label: categories.pets, icon: "pets" },
  { key: "other", label: categories.other, icon: "package" },
];

const kindItems = [
  { key: "", label: "Tất cả" },
  { key: "LOST", label: "Mất đồ" },
  { key: "FOUND", label: "Nhặt được" },
];

export default function Home() {
  const { session } = useSession();
  return (
    <Page
      title={session ? "" : "Đồ thất lạc, kết nối lại."}
      subtitle={
        session
          ? undefined
          : "Tìm món đồ bạn bỏ quên. Giúp một người nhận lại thứ quan trọng."
      }
      wide={Boolean(session)}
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
  const [searchFocused, setSearchFocused] = useState(false);
  const [rows, setRows] = useState<Report[]>([]),
    [page, setPage] = useState(1),
    [totalCount, setTotalCount] = useState<number | null>(null),
    [text, setText] = useState(""),
    [kind, setKind] = useState(""),
    [category, setCategory] = useState(""),
    [area, setArea] = useState(""),
    [mine, setMine] = useState(false),
    [photo, setPhoto] = useState<PickedPhoto | null>(null),
    [notice, setNotice] = useState("");
  const a = useAction();

  async function load(
    overrides?: {
      clear?: boolean;
      kind?: string;
      category?: string;
      area?: string;
      text?: string;
      page?: number;
      mine?: boolean;
    },
  ) {
    const clear = overrides?.clear ?? false;
    const nextKind = overrides?.kind ?? kind;
    const nextCategory = overrides?.category ?? category;
    const nextArea = overrides?.area ?? area;
    const nextText = overrides?.text ?? text;
    const nextMine = overrides?.mine ?? mine;
    const nextPage = overrides?.page ?? 1;
    const from = (nextPage - 1) * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;

    let q = supabase
      .from("reports")
      .select(
        "id,title,kind,category,area,status,owner_id,occurred_at,ai_status,hidden",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(from, to);
    if (nextMine) q = q.eq("owner_id", session!.user.id);
    else q = q.eq("status", "open").eq("hidden", false);
    if (!clear && nextKind) q = q.eq("kind", nextKind);
    if (!clear && nextCategory) q = q.eq("category", nextCategory);
    if (!clear && nextArea.trim()) q = q.ilike("area", `%${nextArea.trim()}%`);
    if (!clear && nextText.trim())
      q = q.textSearch("search_document", nextText.trim(), {
        type: "websearch",
        config: "simple",
      });
    const res = await q;
    setRows(unwrap(res) as Report[]);
    setTotalCount(typeof res.count === "number" ? res.count : null);
    setPage(nextPage);
    setNotice("Kết quả từ khóa và bộ lọc");
  }

  useFocusEffect(
    useCallback(() => {
      a.run(() => load({ page: 1 }));
    }, [session?.user.id, mine]),
  );

  async function semantic() {
    const f = new FormData();
    f.append("text", text);
    f.append("limit", String(PAGE_SIZE));
    if (kind) f.append("kind", kind);
    if (category) f.append("category", category);
    if (area) f.append("area", area);
    if (photo) await appendPhoto(f, "photo", photo);
    const data = await (
      await api("/search", { method: "POST", body: f })
    ).json();
    setRows(data.results);
    setPage(1);
    setTotalCount(data.results.length);
    setNotice(data.notice);
  }

  async function resetFilters() {
    setText("");
    setKind("");
    setCategory("");
    setArea("");
    setPhoto(null);
    await load({
      clear: true,
      kind: "",
      category: "",
      area: "",
      text: "",
      page: 1,
    });
  }

  function goToPage(nextPage: number) {
    if (Platform.OS === "web" && typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    void a.run(() => load({ page: nextPage }));
  }

  const totalPages =
    totalCount && totalCount > 0 ? Math.ceil(totalCount / PAGE_SIZE) : 1;
  const aiDisabled = a.busy || (!text.trim() && !photo);

  return (
    <View style={{ gap: space.lg }}>
      {/* Floating Pill Search Bar */}
      <View style={ui.searchWrap}>
        <View
          style={[
            ui.searchPill,
            searchFocused && {
              borderColor: colors.focus,
              shadowOpacity: 0.1,
            },
          ]}
        >
          <TextInput
            accessibilityLabel="Bạn đang tìm gì?"
            placeholder="Tìm đồ thất lạc hoặc mô tả…"
            placeholderTextColor={colors.placeholder}
            selectionColor={colors.green}
            value={text}
            onChangeText={setText}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            returnKeyType="search"
            onSubmitEditing={() => {
              void a.run(() => (photo ? semantic() : load({ page: 1 })));
            }}
            style={ui.searchInput}
          />
          {!compact && (
            <>
              <View style={ui.pillDivider} />
              <TextInput
                accessibilityLabel="Khu vực"
                placeholder="TP.HCM"
                placeholderTextColor={colors.placeholder}
                selectionColor={colors.green}
                value={area}
                onChangeText={setArea}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setSearchFocused(false)}
                returnKeyType="search"
                onSubmitEditing={() => {
                  void a.run(() => (photo ? semantic() : load({ page: 1 })));
                }}
                style={ui.areaInput}
              />
            </>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={photo ? "Đổi ảnh tìm kiếm" : "Chọn ảnh tìm kiếm"}
            disabled={a.busy}
            onPress={() => a.run(async () => setPhoto(await pickPhoto()))}
            style={({ pressed }) => [
              ui.iconCircle,
              photo && { backgroundColor: colors.greenSoft },
              pressed && { opacity: 0.7 },
            ]}
          >
            <Icon name="image" size={18} color={colors.green} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tìm từ khóa"
            disabled={a.busy}
            onPress={() => a.run(() => (photo ? semantic() : load({ page: 1 })))}
            style={({ pressed }) => [
              ui.searchGo,
              pressed && { backgroundColor: colors.greenHover },
              a.busy && { opacity: 0.55 },
            ]}
          >
            <Icon name="search" size={18} color={colors.card} />
          </Pressable>
        </View>
      </View>

      {/* Selected photo preview */}
      {photo && (
        <View style={ui.photoBar}>
          <Image
            source={{ uri: photo.uri }}
            accessibilityLabel="Ảnh dùng để tìm kiếm"
            style={{ width: 48, height: 48, borderRadius: 10 }}
          />
          <View style={{ flex: 1, minWidth: 80 }}>
            <Text style={styles.label}>Tìm bằng ảnh này</Text>
            <Text style={styles.muted}>
              Bấm “Tìm bằng AI” hoặc thêm mô tả để thu hẹp kết quả.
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

      {/* Horizontal Category Icon Strip + Kind Segmented Pill + AI Search */}
      <View
        style={[
          ui.strip,
          compact && { flexDirection: "column", alignItems: "stretch" },
        ]}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={ui.catStrip}
        >
          {categoryItems.map((item) => {
            const active = category === item.key;
            return (
              <Pressable
                key={item.key || "all"}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={item.label}
                onPress={() => {
                  setCategory(item.key);
                  void a.run(() => load({ category: item.key }));
                }}
                style={({ pressed }) => [
                  ui.catTab,
                  active && ui.catTabActive,
                  pressed && { opacity: 0.7 },
                ]}
              >
                <View
                  style={[
                    ui.catIconBox,
                    active && { backgroundColor: colors.greenSoft },
                  ]}
                >
                  <Icon
                    name={item.icon}
                    size={16}
                    color={active ? colors.green : colors.muted}
                  />
                </View>
                <Text
                  style={[
                    ui.catLabel,
                    active && { color: colors.ink, fontWeight: "700" },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={ui.stripRight}>
          <View style={ui.segmented}>
            {kindItems.map((item) => {
              const active = kind === item.key;
              return (
                <Pressable
                  key={item.key || "all"}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={item.label}
                  onPress={() => {
                    setKind(item.key);
                    void a.run(() => load({ kind: item.key }));
                  }}
                  style={[ui.segItem, active && ui.segItemActive]}
                >
                  <Text
                    style={[
                      ui.segText,
                      active && { color: colors.ink, fontWeight: "700" },
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tìm bằng AI"
            accessibilityState={{ disabled: aiDisabled }}
            disabled={aiDisabled}
            onPress={() => a.run(semantic)}
            style={({ pressed }) => [
              ui.aiPill,
              aiDisabled && { opacity: 0.45 },
              pressed && !aiDisabled && { backgroundColor: colors.greenSoft },
            ]}
          >
            <Icon name="sparkles" size={15} color={colors.green} />
            <Text style={ui.aiPillText}>Tìm bằng AI</Text>
          </Pressable>

          {compact && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Bộ lọc"
              onPress={() => setFiltersOpen(!filtersOpen)}
              style={[
                ui.aiPill,
                {
                  borderColor: colors.line,
                  backgroundColor: filtersOpen
                    ? colors.greenSoft
                    : colors.surface,
                },
              ]}
            >
              <Icon name="filters" size={15} color={colors.ink} />
              <Text style={[ui.aiPillText, { color: colors.ink }]}>
                Khu vực
              </Text>
            </Pressable>
          )}
        </View>
      </View>

      {compact && filtersOpen && (
        <View style={{ paddingBottom: space.xs }}>
          <Field
            label="Khu vực"
            placeholder="TP.HCM hoặc tên phường"
            value={area}
            onChangeText={setArea}
            returnKeyType="search"
            onSubmitEditing={() => {
              void a.run(() => load());
            }}
          />
        </View>
      )}

      <ErrorText error={a.error} />

      {/* Compact Result Meta Row */}
      <View style={ui.metaRow}>
        <View style={[styles.row, { gap: 6 }]}>
          <Text
            accessibilityRole="header"
            aria-level={2}
            style={{ fontSize: 15, fontWeight: "700", color: colors.ink }}
          >
            {a.busy
              ? "Đang tìm…"
              : totalCount && totalCount > rows.length
                ? `${rows.length} / ${totalCount} tin hiển thị`
                : `${rows.length} tin hiển thị`}
          </Text>
          <Text style={styles.muted}>
            {mine ? "· Tin bạn đã đăng" : "· TP.HCM"}
          </Text>
          {Boolean(notice) && (
            <Text accessibilityLiveRegion="polite" style={styles.muted}>
              · {notice}
            </Text>
          )}
        </View>
        <View style={[styles.row, { gap: space.md }]}>
          <Text style={[styles.muted, { fontSize: 12.5 }]}>
            AI gợi ý tin liên quan, không xác nhận chủ sở hữu.
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={mine ? "Xem tất cả tin" : "Tin của tôi"}
            onPress={() => setMine(!mine)}
            style={({ pressed }) => [
              ui.mineLink,
              pressed && { opacity: 0.65 },
            ]}
          >
            <Text style={ui.mineLinkText}>
              {mine ? "Xem tất cả tin" : "Tin của tôi →"}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Discovery Grid */}
      {a.busy ? (
        <View
          accessibilityLabel="Đang tải kết quả"
          style={{ flexDirection: "row", flexWrap: "wrap", gap: 20 }}
        >
          {[0, 1, 2, 3].map((i) => (
            <View
              key={i}
              style={{
                width: compact ? "100%" : "23.6%",
                aspectRatio: 4 / 3,
                borderRadius: radius.card,
                backgroundColor: colors.surface,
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
        <>
          <ReportList reports={rows} />
          <Pagination
            page={page}
            totalPages={totalPages}
            totalItems={totalCount}
            busy={a.busy}
            onChange={goToPage}
          />
        </>
      )}
    </View>
  );
}

const ui = StyleSheet.create({
  searchWrap: {
    width: "100%",
    maxWidth: 740,
    alignSelf: "center",
  },
  searchPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.pill,
    paddingVertical: 6,
    paddingLeft: 20,
    paddingRight: 7,
    gap: 8,
    shadowColor: "#0f1d30",
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  searchInput: {
    flex: 1.5,
    minWidth: 0,
    fontSize: 14.5,
    lineHeight: 20,
    color: colors.ink,
    paddingVertical: 8,
  },
  pillDivider: {
    width: 1,
    height: 22,
    backgroundColor: colors.line,
  },
  areaInput: {
    width: 136,
    minWidth: 0,
    fontSize: 13.5,
    lineHeight: 20,
    color: colors.ink,
    paddingHorizontal: 6,
    paddingVertical: 8,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  searchGo: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.green,
    alignItems: "center",
    justifyContent: "center",
  },
  photoBar: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.md,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    padding: space.md,
  },
  strip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  catStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 20,
    paddingRight: space.md,
  },
  catTab: {
    alignItems: "center",
    gap: 5,
    paddingBottom: 6,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  catTabActive: {
    borderBottomColor: colors.green,
  },
  catIconBox: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  catLabel: {
    fontSize: 12.5,
    lineHeight: 16,
    fontWeight: "500",
    color: colors.muted,
  },
  stripRight: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 10,
  },
  segmented: {
    flexDirection: "row",
    backgroundColor: colors.surface,
    padding: 4,
    borderRadius: radius.pill,
    gap: 2,
  },
  segItem: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: radius.pill,
  },
  segItemActive: {
    backgroundColor: colors.card,
    shadowColor: "#0f1d30",
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  segText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
    color: colors.muted,
  },
  aiPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: "#d1deec",
    backgroundColor: "#f4f8fc",
  },
  aiPillText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
    color: colors.green,
  },
  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
  },
  mineLink: {
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  mineLinkText: {
    fontSize: 13.5,
    fontWeight: "600",
    color: colors.green,
  },
});

