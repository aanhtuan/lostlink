import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { router, useFocusEffect } from "expo-router";
import { api, categories, supabase, unwrap, type Report } from "../src/client";
import { useSession } from "../src/session";
import { Icon, type IconName } from "../src/icons";
import {
  font,
  space,
  radius,
  breakpoints,
  useTheme,
  type ThemeColors,
} from "../src/theme";
import { appendPhoto, pickPhoto, type PickedPhoto } from "../src/photos";
import {
  CountUpNumber,
  FadeInView,
  ScalePressable,
  SkeletonBox,
} from "../src/motion";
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
  StatusBadge,
  useAction,
  useI18n,
  useStyles,
} from "../src/ui";

const PAGE_SIZE = 12;

type SearchFilters = {
  text: string;
  kind: string;
  category: string;
  area: string;
};
type SearchAttempt = SearchFilters & {
  mode: "keyword" | "ai";
  photo: PickedPhoto | null;
  related?: boolean;
};

const categoryItems: {
  key: string;
  vi: string;
  en: string;
  tagVi: string;
  tagEn: string;
}[] = [
  {
    key: "",
    vi: "Mọi loại",
    en: "All categories",
    tagVi: "Tất cả danh mục",
    tagEn: "All categories",
  },
  {
    key: "electronics",
    vi: categories.electronics,
    en: "Electronics",
    tagVi: "#điện-tử",
    tagEn: "#electronics",
  },
  {
    key: "documents",
    vi: categories.documents,
    en: "Documents",
    tagVi: "#giấy-tờ",
    tagEn: "#documents",
  },
  {
    key: "keys",
    vi: categories.keys,
    en: "Keys",
    tagVi: "#chìa-khóa",
    tagEn: "#keys",
  },
  {
    key: "bags",
    vi: categories.bags,
    en: "Bags & Wallets",
    tagVi: "#túi-ví",
    tagEn: "#bags",
  },
  {
    key: "pets",
    vi: categories.pets,
    en: "Pets",
    tagVi: "#thú-cưng",
    tagEn: "#pets",
  },
  {
    key: "other",
    vi: categories.other,
    en: "Other",
    tagVi: "#khác",
    tagEn: "#other",
  },
];

const kindItems = [
  { key: "", vi: "Tất cả", en: "All" },
  { key: "FOUND", vi: "Nhặt được", en: "Found" },
  { key: "LOST", vi: "Mất đồ", en: "Lost" },
];

export default function Home() {
  const { session } = useSession();
  const { tr } = useI18n();
  return (
    <Page
      title={
        session
          ? ""
          : tr("Đồ thất lạc, kết nối lại.", "Lost items, reconnected.")
      }
      subtitle={
        session
          ? undefined
          : tr(
              "Tìm món đồ bạn bỏ quên. Giúp một người nhận lại thứ quan trọng.",
              "Find what you left behind. Help someone recover what matters.",
            )
      }
      wide={Boolean(session)}
    >
      <Gate>
        <Discovery />
      </Gate>
    </Page>
  );
}

function OverviewTile({
  label,
  value,
  tone = "neutral",
  onPress,
}: {
  label: string;
  value: number;
  tone?: "neutral" | "emerald" | "amber";
  onPress?: () => void;
}) {
  const { colors, isDark } = useTheme();
  const [hovered, setHovered] = useState(false);

  const bg =
    tone === "emerald"
      ? colors.emeraldSoft
      : tone === "amber"
        ? colors.amberSoft
        : colors.surface;
  const border =
    tone === "emerald"
      ? hovered
        ? colors.emerald
        : colors.emeraldBorder
      : tone === "amber"
        ? hovered
          ? colors.amber
          : colors.amberBorder
        : hovered
          ? colors.inputLine
          : colors.line;
  const fg =
    tone === "emerald"
      ? colors.emerald
      : tone === "amber"
        ? colors.amber
        : colors.ink;
  const labelColor =
    tone === "emerald"
      ? colors.emerald
      : tone === "amber"
        ? colors.amber
        : colors.muted;

  return (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={`${label}: ${value}`}
      disabled={!onPress}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => ({
        width: "48%",
        flexGrow: 1,
        backgroundColor:
          hovered && tone === "neutral" ? colors.surfaceHover : bg,
        borderWidth: 1,
        borderColor: border,
        borderRadius: 8,
        padding: 13,
        gap: 12,
        transform: pressed && onPress ? [{ scale: 0.985 }] : undefined,
        ...(hovered && Platform.OS === "web"
          ? ({
              boxShadow: isDark
                ? "0 4px 14px rgba(0, 0, 0, 0.28)"
                : "0 3px 10px rgba(20, 20, 19, 0.05)",
            } as any)
          : {}),
      })}
    >
      <Text
        style={{
          fontSize: 12,
          lineHeight: 16,
          fontWeight: "500",
          color: labelColor,
        }}
      >
        {label}
      </Text>
      <CountUpNumber
        value={value}
        style={{
          fontFamily: font.mono,
          fontSize: 22,
          lineHeight: 26,
          fontWeight: "600",
          color: fg,
        }}
      />
    </Pressable>
  );
}

function QuickActionItem({
  icon,
  title,
  subtitle,
  onPress,
}: {
  icon: IconName;
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const [hovered, setHovered] = useState(false);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingVertical: 10,
        paddingHorizontal: 10,
        borderRadius: radius.control,
        borderWidth: 1,
        borderColor: hovered ? colors.inputLine : "transparent",
        backgroundColor: hovered || pressed ? colors.surface : "transparent",
        transform: pressed ? [{ scale: 0.99 }] : undefined,
      })}
    >
      <View
        style={{
          width: 32,
          height: 32,
          borderRadius: radius.sm,
          backgroundColor: hovered ? colors.surfaceHover : colors.surface,
          borderWidth: 1,
          borderColor: hovered ? colors.inputLine : colors.line,
          alignItems: "center",
          justifyContent: "center",
          transform: hovered ? [{ scale: 1.06 }] : undefined,
        }}
      >
        <Icon name={icon} size={15} color={colors.ink} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text
          style={{
            fontSize: 13.5,
            lineHeight: 18,
            fontWeight: "600",
            color: colors.ink,
          }}
          numberOfLines={1}
        >
          {title}
        </Text>
        <Text
          style={{
            fontSize: 12,
            lineHeight: 16,
            color: colors.muted,
          }}
          numberOfLines={1}
        >
          {subtitle}
        </Text>
      </View>
      <View style={hovered ? { transform: [{ translateX: 4 }] } : undefined}>
        <Icon
          name="arrowRight"
          size={14}
          color={hovered ? colors.ink : colors.muted}
        />
      </View>
    </Pressable>
  );
}

function Discovery() {
  const { session } = useSession();
  const { colors } = useTheme();
  const { tr, noticeLabel } = useI18n();
  const s = useStyles();
  const ui = useDiscoveryStyles(colors);
  const { width } = useWindowDimensions();
  const isDesktop = width >= breakpoints.desktop;
  const compact = width < breakpoints.tablet;
  const searchRef = useRef<{ focus?: () => void } | null>(null);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (
        e.key === "/" &&
        tag !== "INPUT" &&
        tag !== "TEXTAREA" &&
        !(e.target as HTMLElement | null)?.isContentEditable
      ) {
        e.preventDefault();
        requestAnimationFrame(() => {
          searchRef.current?.focus?.();
        });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [hoveredKind, setHoveredKind] = useState<string | null>(null);
  const [hoveredCat, setHoveredCat] = useState<string | null>(null);
  const [hoveredSearchBtn, setHoveredSearchBtn] = useState<string | null>(null);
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
  const [attempt, setAttempt] = useState<SearchAttempt | null>(null);
  const a = useAction();

  async function load(
    overrides?: Partial<SearchFilters> & {
      page?: number;
      related?: boolean;
    },
  ) {
    const nextKind = overrides?.kind ?? kind;
    const nextCategory = overrides?.category ?? category;
    const nextArea = overrides?.area ?? area;
    const nextText = overrides?.text ?? text;
    const nextPage = overrides?.page ?? 1;
    const from = (nextPage - 1) * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;

    let q = supabase
      .from("reports")
      .select(
        "id,title,kind,category,area,description,status,owner_id,occurred_at,ai_status,hidden,return_unverified",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(from, to);
    if (mine) q = q.eq("owner_id", session!.user.id);
    else q = q.eq("status", "open").eq("hidden", false);
    if (nextKind) q = q.eq("kind", nextKind);
    if (nextCategory) q = q.eq("category", nextCategory);
    if (nextArea.trim()) q = q.ilike("area", `%${nextArea.trim()}%`);
    if (nextText.trim())
      q = q.textSearch("search_document", nextText.trim(), {
        type: "websearch",
        config: "simple",
      });
    const res = await q;
    setRows(unwrap(res) as Report[]);
    setTotalCount(typeof res.count === "number" ? res.count : null);
    setPage(nextPage);
    setAttempt({
      mode: "keyword",
      photo: null,
      text: nextText,
      kind: nextKind,
      category: nextCategory,
      area: nextArea,
      related: overrides?.related,
    });
    setNotice(
      overrides?.related
        ? tr("Tin cùng danh mục", "Reports in the same category")
        : "Kết quả từ khóa và bộ lọc",
    );
  }

  useFocusEffect(
    useCallback(() => {
      a.run(() => load({ page: 1 }));
    }, [session?.user.id, mine]),
  );

  async function semantic(
    overrides?: Partial<SearchFilters & { photo: PickedPhoto | null }>,
  ) {
    const query = { text, kind, category, area, photo, ...overrides };
    const f = new FormData();
    f.append("text", query.text);
    f.append("limit", String(PAGE_SIZE));
    if (query.kind) f.append("kind", query.kind);
    if (query.category) f.append("category", query.category);
    if (query.area.trim()) f.append("area", query.area.trim());
    if (query.photo) await appendPhoto(f, "photo", query.photo);
    const data = await (
      await api("/search", { method: "POST", body: f })
    ).json();
    setRows(data.results);
    setPage(1);
    setTotalCount(data.results.length);
    setAttempt({ ...query, mode: "ai" });
    setNotice(data.notice);
  }

  const hasSearch = Boolean(
    attempt &&
    (attempt.text.trim() ||
      attempt.area.trim() ||
      attempt.kind ||
      attempt.category ||
      attempt.photo),
  );
  const relatedMode =
    !attempt || mine
      ? null
      : attempt.category && (attempt.text.trim() || attempt.photo)
        ? "category"
        : attempt.mode === "keyword" && attempt.text.trim()
          ? "ai"
          : attempt.photo && attempt.text.trim()
            ? "photo"
            : null;

  async function recoverSearch(action: "area" | "related") {
    if (!attempt) return;
    const next = { ...attempt };
    if (action === "area") {
      next.area = "";
      if (next.mode === "ai") await semantic(next);
      else await load(next);
    } else if (relatedMode === "category") {
      next.text = "";
      next.photo = null;
      await load({ ...next, related: true });
    } else if (relatedMode) {
      if (relatedMode === "photo") next.text = "";
      await semantic(next);
    } else return;
    setText(next.text);
    setKind(next.kind);
    setCategory(next.category);
    setArea(next.area);
    setPhoto(next.photo);
  }

  async function resetFilters() {
    setText("");
    setKind("");
    setCategory("");
    setArea("");
    setPhoto(null);
    await load({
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
    void a.run(() => load({ ...attempt, page: nextPage }));
  }

  const totalPages =
    totalCount && totalCount > 0 ? Math.ceil(totalCount / PAGE_SIZE) : 1;
  const aiDisabled = a.busy || mine || (!text.trim() && !photo);
  const hasActiveFilter = Boolean(
    text.trim() || kind || category || area.trim() || photo,
  );
  const foundCount = rows.filter((r) => r.kind === "FOUND").length;
  const lostCount = rows.filter((r) => r.kind === "LOST").length;

  return (
    <View style={{ gap: 22 }}>
      {/* Top Asymmetric Bento Row (Editorial Hero + Displayed Records Overview) */}
      <FadeInView
        duration={440}
        distance={12}
        style={{
          flexDirection: isDesktop ? "row" : "column",
          alignItems: "stretch",
          gap: 18,
        }}
      >
        {/* Hero Editorial Bento Card */}
        <View
          style={[
            ui.heroBento,
            isDesktop && { flex: 1.5, minWidth: 0 },
            Platform.OS === "web" &&
              ({
                backgroundImage: `radial-gradient(${colors.dotPattern} 1px, transparent 1px)`,
                backgroundSize: "18px 18px",
              } as any),
          ]}
        >
          <StatusBadge
            label={tr(
              "Cộng đồng kết nối đồ thất lạc",
              "Lost & Found Community",
            )}
            tone="emerald"
            dot
            pulse
          />
          <Text
            style={[ui.heroSerif, compact && { fontSize: 28, lineHeight: 34 }]}
          >
            {tr(
              "Kết nối lại những món đồ quan trọng.",
              "Reconnect items with their rightful owners.",
            )}
          </Text>
          <Text
            style={[s.muted, { fontSize: 14, lineHeight: 22, maxWidth: 560 }]}
          >
            {tr(
              "Tra cứu tin mất và nhặt theo mô tả, khu vực hoặc đối chiếu đặc điểm hình ảnh bằng AI. Bằng chứng sở hữu luôn được bảo mật riêng tư giữa hai bên.",
              "Search lost and found reports by description, area, or AI visual matching. Ownership proof remains strictly private between participants.",
            )}
          </Text>
          <View style={[s.row, { paddingTop: 4, gap: 10 }]}>
            <Button
              title={tr("Đăng tin mới", "Post a Report")}
              icon="arrowUpRight"
              onPress={() => router.push("/report/new")}
            />
            <Button
              title={tr("Yêu cầu của tôi", "My Claims")}
              secondary
              onPress={() => router.push("/claims")}
            />
          </View>
        </View>

        {/* Overview Bento Card (Strictly factual displayed record counts) */}
        <View
          style={[
            ui.overviewBento,
            isDesktop ? { width: 348, flexShrink: 0 } : { width: "100%" },
          ]}
        >
          <View style={[s.row, { justifyContent: "space-between" }]}>
            <Text style={ui.bentoKicker}>
              {tr("TỔNG QUAN HIỂN THỊ", "DISPLAY OVERVIEW")}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                mine
                  ? tr("Xem tất cả tin", "All reports")
                  : tr("Tin của tôi", "My reports")
              }
              onPress={() => setMine(!mine)}
              style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
            >
              <Text
                style={{ fontSize: 12, fontWeight: "600", color: colors.ink }}
              >
                {mine
                  ? tr("Tất cả tin", "All reports")
                  : tr("Tin của tôi", "My reports")}
              </Text>
              <Icon name="arrowUpRight" size={12} color={colors.muted} />
            </Pressable>
          </View>

          <View style={ui.bentoGrid}>
            <OverviewTile
              label={tr("Đang hiển thị", "Displayed")}
              value={rows.length}
              onPress={() => {
                setKind("");
                void a.run(() => load({ kind: "" }));
              }}
            />
            <OverviewTile
              label={tr("Tổng khớp lọc", "Total matched")}
              value={totalCount ?? rows.length}
            />
            <OverviewTile
              label={tr("Nhặt được", "Found")}
              value={foundCount}
              tone="emerald"
              onPress={() => {
                setKind("FOUND");
                void a.run(() => load({ kind: "FOUND" }));
              }}
            />
            <OverviewTile
              label={tr("Mất đồ", "Lost")}
              value={lostCount}
              tone="amber"
              onPress={() => {
                setKind("LOST");
                void a.run(() => load({ kind: "LOST" }));
              }}
            />
          </View>
        </View>
      </FadeInView>

      {/* Utilitarian Search Bar + Filter Tabs & Topic Tags */}
      <FadeInView delay={70} duration={420} distance={10} style={{ gap: 14 }}>
        <View
          style={[ui.searchBar, searchFocused && { borderColor: colors.focus }]}
        >
          <Icon name="search" size={15} color={colors.muted} />
          <TextInput
            ref={(el) => {
              searchRef.current = el;
            }}
            accessibilityLabel={tr(
              "Bạn đang tìm gì?",
              "What are you looking for?",
            )}
            placeholder={tr(
              "Tìm đồ thất lạc hoặc mô tả đặc điểm…",
              "Search lost items or describe details…",
            )}
            placeholderTextColor={colors.placeholder}
            selectionColor={colors.ink}
            value={text}
            onChangeText={setText}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            returnKeyType="search"
            onSubmitEditing={() => {
              void a.run(() =>
                photo && !mine ? semantic() : load({ page: 1 }),
              );
            }}
            style={ui.searchInput}
          />
          {!compact && (
            <>
              <View style={ui.kbdBox}>
                <Text style={ui.kbdText}>/</Text>
              </View>
              <View style={ui.barDivider} />
              <Icon name="pin" size={14} color={colors.muted} />
              <TextInput
                accessibilityLabel={tr("Khu vực", "Area")}
                placeholder={tr("Tên đường hoặc phường", "Street or ward")}
                placeholderTextColor={colors.placeholder}
                selectionColor={colors.ink}
                value={area}
                onChangeText={setArea}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setSearchFocused(false)}
                returnKeyType="search"
                onSubmitEditing={() => {
                  void a.run(() =>
                    photo && !mine ? semantic() : load({ page: 1 }),
                  );
                }}
                style={ui.areaInput}
              />
            </>
          )}

          <ScalePressable
            scaleTo={0.97}
            accessibilityRole="button"
            accessibilityLabel={
              photo
                ? tr("Đổi ảnh tìm kiếm", "Change search photo")
                : tr("Chọn ảnh tìm kiếm", "Select search photo")
            }
            disabled={a.busy}
            onPress={() => a.run(async () => setPhoto(await pickPhoto()))}
            onHoverIn={() => setHoveredSearchBtn("photo")}
            onHoverOut={() => setHoveredSearchBtn(null)}
            style={[
              ui.squareAction,
              hoveredSearchBtn === "photo" && {
                backgroundColor: colors.surfaceHover,
                borderColor: colors.inputLine,
              },
              photo && {
                backgroundColor: colors.emeraldSoft,
                borderColor: colors.emeraldBorder,
              },
            ]}
          >
            <Icon
              name="image"
              size={15}
              color={photo ? colors.emerald : colors.ink}
            />
          </ScalePressable>

          <ScalePressable
            scaleTo={0.97}
            accessibilityRole="button"
            accessibilityLabel={tr("Tìm bằng AI", "AI Search")}
            accessibilityState={{ disabled: aiDisabled }}
            disabled={aiDisabled}
            onPress={() => a.run(semantic)}
            onHoverIn={() => setHoveredSearchBtn("ai")}
            onHoverOut={() => setHoveredSearchBtn(null)}
            style={[
              ui.aiButton,
              hoveredSearchBtn === "ai" &&
                !aiDisabled && {
                  backgroundColor: colors.surfaceHover,
                  borderColor: colors.inputLine,
                },
              aiDisabled && { opacity: 0.42 },
            ]}
          >
            <Icon name="sparkles" size={13} color={colors.ink} />
            {!compact && (
              <Text style={ui.aiButtonText}>
                {tr("Tìm bằng AI", "AI Search")}
              </Text>
            )}
          </ScalePressable>

          <ScalePressable
            scaleTo={0.97}
            accessibilityRole="button"
            accessibilityLabel={tr("Tìm từ khóa", "Search keywords")}
            disabled={a.busy}
            onPress={() =>
              a.run(() => (photo && !mine ? semantic() : load({ page: 1 })))
            }
            onHoverIn={() => setHoveredSearchBtn("go")}
            onHoverOut={() => setHoveredSearchBtn(null)}
            style={[
              ui.goButton,
              hoveredSearchBtn === "go" &&
                !a.busy && {
                  backgroundColor: colors.greenHover,
                },
              a.busy && { opacity: 0.55 },
            ]}
          >
            <Text style={ui.goButtonText}>{tr("Tìm", "Search")}</Text>
          </ScalePressable>
        </View>

        <View style={s.row}>
          <Button
            secondary
            title={tr("Tìm theo hành trình", "Search by journey")}
            onPress={() => router.push("/journey")}
          />
        </View>

        {photo && (
          <FadeInView duration={240} distance={6} style={ui.photoBar}>
            <Image
              source={{ uri: photo.uri }}
              accessibilityLabel={tr(
                "Ảnh dùng để tìm kiếm",
                "Photo used for search",
              )}
              style={{
                width: 48,
                height: 48,
                borderRadius: radius.sm,
                borderWidth: 1,
                borderColor: colors.line,
              }}
            />
            <View style={{ flex: 1, minWidth: 80 }}>
              <Text style={s.label}>
                {tr("Tìm bằng ảnh này", "Search with this photo")}
              </Text>
              <Text style={s.muted}>
                {tr(
                  "Bấm “Tìm bằng AI” hoặc thêm mô tả để thu hẹp kết quả.",
                  "Press “AI Search” or add a description to narrow results.",
                )}
              </Text>
            </View>
            <Button
              title={tr("Bỏ ảnh tìm kiếm", "Remove photo")}
              icon="close"
              secondary
              onPress={() => setPhoto(null)}
            />
          </FadeInView>
        )}

        {/* Kind Filter Tabs + Category Topic Tags */}
        <View style={{ gap: 10 }}>
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: space.sm,
            }}
          >
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            >
              {kindItems.map((item) => {
                const active = kind === item.key;
                const hovered = hoveredKind === (item.key || "all");
                const itemLabel = tr(item.vi, item.en);
                const count =
                  item.key === ""
                    ? (totalCount ?? rows.length)
                    : item.key === "FOUND"
                      ? foundCount
                      : lostCount;
                return (
                  <Pressable
                    key={item.key || "all"}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={itemLabel}
                    onPress={() => {
                      setKind(item.key);
                      void a.run(() => load({ kind: item.key }));
                    }}
                    onHoverIn={() => setHoveredKind(item.key || "all")}
                    onHoverOut={() => setHoveredKind(null)}
                    style={[
                      ui.kindTab,
                      !active &&
                        hovered && {
                          backgroundColor: colors.surface,
                          borderColor: colors.inputLine,
                        },
                      active && {
                        backgroundColor: colors.green,
                        borderColor: colors.green,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12.5,
                        fontWeight: active ? "700" : "500",
                        color: active
                          ? colors.onPrimary
                          : hovered
                            ? colors.ink
                            : colors.muted,
                      }}
                    >
                      {itemLabel}
                    </Text>
                    <Text
                      style={{
                        fontFamily: font.mono,
                        fontSize: 11,
                        color: active ? colors.onPrimary : colors.muted,
                        opacity: active ? 0.85 : 0.7,
                      }}
                    >
                      {count}
                    </Text>
                  </Pressable>
                );
              })}

              {compact && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={tr("Bộ lọc", "Filters")}
                  onPress={() => setFiltersOpen(!filtersOpen)}
                  style={[
                    ui.kindTab,
                    filtersOpen && { borderColor: colors.inputLine },
                  ]}
                >
                  <Icon name="filters" size={13} color={colors.ink} />
                  <Text style={{ fontSize: 12.5, color: colors.ink }}>
                    {tr("Khu vực", "Area")}
                  </Text>
                </Pressable>
              )}
            </View>

            <View style={[s.row, { gap: 10 }]}>
              {hasActiveFilter && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={tr("Xóa bộ lọc", "Clear filters")}
                  onPress={() => a.run(resetFilters)}
                  style={ui.clearBtn}
                >
                  <Icon name="close" size={11} color={colors.ink} />
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "600",
                      color: colors.ink,
                    }}
                  >
                    {tr("Xóa lọc", "Clear")}
                  </Text>
                </Pressable>
              )}
              <Text style={[s.muted, { fontSize: 12, minWidth: 0, flexShrink: 1 }]}>
                {a.busy
                  ? tr("Đang tìm…", "Searching…")
                  : `${rows.length}${totalCount && totalCount > rows.length ? ` / ${totalCount}` : ""} ${tr("tin hiển thị", "reports shown")}`}
                {mine
                  ? tr(" · Tin của tôi", " · My reports")
                  : attempt?.area.trim()
                    ? ` · ${attempt.area.trim()}`
                    : ""}
                {notice ? ` · ${noticeLabel(notice)}` : ""}
              </Text>
            </View>
          </View>

          {/* Topic-style Category Tags */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{
              flexDirection: "row",
              alignItems: "center",
              gap: 7,
            }}
          >
            <Text style={[s.muted, { fontSize: 12, marginRight: 2 }]}>
              {tr("Danh mục:", "Topics:")}
            </Text>
            {categoryItems.map((item) => {
              const active = category === item.key;
              const hovered = hoveredCat === (item.key || "all");
              return (
                <Pressable
                  key={item.key || "all"}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={tr(item.vi, item.en)}
                  onPress={() => {
                    setCategory(item.key);
                    void a.run(() => load({ category: item.key }));
                  }}
                  onHoverIn={() => setHoveredCat(item.key || "all")}
                  onHoverOut={() => setHoveredCat(null)}
                  style={[
                    ui.topicTag,
                    !active &&
                      hovered && {
                        backgroundColor: colors.surfaceHover,
                        borderColor: colors.inputLine,
                      },
                    active && {
                      backgroundColor: colors.emeraldSoft,
                      borderColor: colors.emeraldBorder,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontFamily: item.key ? font.mono : undefined,
                      fontSize: 12,
                      fontWeight: active ? "600" : "500",
                      color: active
                        ? colors.emerald
                        : hovered
                          ? colors.ink
                          : colors.muted,
                    }}
                  >
                    {tr(item.tagVi, item.tagEn)}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {compact && filtersOpen && (
            <FadeInView duration={220} distance={4}>
              <Field
                label={tr("Khu vực", "Area")}
                placeholder={tr("Tên đường hoặc phường", "Street or ward")}
                value={area}
                onChangeText={setArea}
                returnKeyType="search"
                onSubmitEditing={() => {
                  void a.run(() => (photo && !mine ? semantic() : load()));
                }}
              />
            </FadeInView>
          )}
        </View>
      </FadeInView>

      <ErrorText error={a.error} />

      {/* Main Content Split: 2-Column Feed / Grid + Quick Actions Sidebar */}
      <View
        style={{
          flexDirection: isDesktop ? "row" : "column",
          alignItems: isDesktop ? "flex-start" : "stretch",
          gap: 18,
        }}
      >
        <View style={isDesktop ? { flex: 1, minWidth: 0 } : { width: "100%" }}>
          {a.busy ? (
            <View
              accessibilityLabel={tr("Đang tải kết quả", "Loading results")}
              style={{ flexDirection: "row", flexWrap: "wrap", gap: 16 }}
            >
              {[0, 1, 2, 3].map((i) => (
                <View
                  key={i}
                  style={{
                    width: compact ? "100%" : "48.8%",
                    backgroundColor: colors.card,
                    borderRadius: radius.card,
                    borderWidth: 1,
                    borderColor: colors.line,
                    padding: 16,
                    gap: 12,
                  }}
                >
                  <SkeletonBox
                    style={{ height: 18, width: "45%", borderRadius: 4 }}
                  />
                  <SkeletonBox
                    style={{
                      width: "100%",
                      aspectRatio: 16 / 10,
                      borderRadius: radius.control,
                    }}
                  />
                  <SkeletonBox
                    style={{ height: 18, width: "82%", borderRadius: 4 }}
                  />
                  <SkeletonBox
                    style={{ height: 14, width: "60%", borderRadius: 4 }}
                  />
                </View>
              ))}
            </View>
          ) : !rows.length && attempt && !a.error ? (
            <Card>
              <EmptyState
                title={
                  hasSearch
                    ? tr(
                        "Chưa tìm thấy tin phù hợp",
                        "No matching reports found",
                      )
                    : mine
                      ? tr("Bạn chưa đăng tin nào", "You haven’t posted yet")
                      : tr("Chưa có tin đang mở", "No open reports yet")
                }
                description={
                  hasSearch
                    ? tr(
                        "Thử từ khóa ngắn hơn, ví dụ “ví nâu” hoặc “chìa khóa xe”, hoặc bỏ bớt một điều kiện tìm.",
                        "Try a shorter keyword, like “brown wallet” or “car keys”, or remove one search filter.",
                      )
                    : tr(
                        "Đăng tin để người khác có thể kết nối với bạn.",
                        "Post a report so others can connect with you.",
                      )
                }
                action={
                  hasSearch ? (
                    <View style={[s.row, { justifyContent: "center" }]}>
                      <Button
                        title={tr("Thử từ khóa khác", "Try another keyword")}
                        icon="search"
                        minHeight={44}
                        onPress={() => searchRef.current?.focus?.()}
                      />
                      {Boolean(attempt.area.trim()) && (
                        <Button
                          title={tr("Nới khu vực", "Expand area")}
                          icon="pin"
                          minHeight={44}
                          secondary
                          onPress={() => a.run(() => recoverSearch("area"))}
                        />
                      )}
                      {relatedMode && (
                        <Button
                          title={
                            relatedMode === "category"
                              ? tr(
                                  "Xem tin cùng danh mục",
                                  "Browse the same category",
                                )
                              : relatedMode === "photo"
                                ? tr(
                                    "Thử chỉ tìm bằng ảnh",
                                    "Search with the photo only",
                                  )
                                : tr(
                                    "Xem tin gần giống",
                                    "Look for similar reports",
                                  )
                          }
                          icon="sparkles"
                          minHeight={44}
                          secondary
                          onPress={() => a.run(() => recoverSearch("related"))}
                        />
                      )}
                    </View>
                  ) : (
                    <Button
                      title={tr("Đăng tin", "Post a report")}
                      icon="plus"
                      minHeight={44}
                      onPress={() => router.push("/report/new")}
                    />
                  )
                }
              />
            </Card>
          ) : rows.length > 0 ? (
            <View style={{ gap: space.lg }}>
              <ReportList reports={rows} columns={2} />
              <Pagination
                page={page}
                totalPages={totalPages}
                totalItems={totalCount}
                busy={a.busy}
                onChange={goToPage}
              />
            </View>
          ) : null}
        </View>

        {/* Right Utilitarian Quick Actions Sidebar */}
        <FadeInView
          delay={130}
          duration={440}
          distance={12}
          style={
            isDesktop
              ? { width: 348, flexShrink: 0, gap: 16 }
              : { width: "100%", gap: 16 }
          }
        >
          <View style={ui.sidebarCard}>
            <Text style={[ui.bentoKicker, { paddingHorizontal: 10 }]}>
              {tr("THAO TÁC NHANH", "QUICK ACTIONS")}
            </Text>
            <View style={{ gap: 2 }}>
              <QuickActionItem
                icon="plus"
                title={tr(
                  "Đăng tin mất hoặc nhặt đồ",
                  "Post a lost or found item",
                )}
                subtitle={tr(
                  "Mô tả đặc điểm công khai và khu vực",
                  "Share public traits and neighborhood",
                )}
                onPress={() => router.push("/report/new")}
              />
              <QuickActionItem
                icon="sparkles"
                title={tr(
                  "Tìm kiếm đối ứng bằng ảnh",
                  "Visual AI match search",
                )}
                subtitle={tr(
                  "Chọn ảnh đồ vật để AI gợi ý tin khớp",
                  "Upload a photo for AI counterpart matches",
                )}
                onPress={() => {
                  void a.run(async () => setPhoto(await pickPhoto()));
                }}
              />
              <QuickActionItem
                icon="handshake"
                title={tr(
                  "Yêu cầu & lịch hẹn bàn giao",
                  "Claims & handover schedule",
                )}
                subtitle={tr(
                  "Trao đổi riêng tư và xác nhận trả đồ",
                  "Coordinate privately and confirm return",
                )}
                onPress={() => router.push("/claims")}
              />
              <QuickActionItem
                icon="bell"
                title={tr("Thông báo cập nhật", "Activity notifications")}
                subtitle={tr(
                  "Xem phản hồi mới về tin của bạn",
                  "Check new updates on your reports",
                )}
                onPress={() => router.push("/notifications")}
              />
            </View>
          </View>

          <View style={[ui.sidebarCard, { padding: 18, gap: 8 }]}>
            <View style={[s.row, { gap: 7 }]}>
              <Icon name="shield" size={14} color={colors.emerald} />
              <Text style={ui.bentoKicker}>
                {tr("NGUYÊN TẮC BẢO MẬT", "PRIVACY PRINCIPLE")}
              </Text>
            </View>
            <Text style={[s.muted, { fontSize: 12.5, lineHeight: 19 }]}>
              {tr(
                "AI chỉ gợi ý tin có đặc điểm liên quan, không chứng minh quyền sở hữu. Giữ lại một chi tiết riêng để đối chiếu trong yêu cầu nhận đồ.",
                "AI only suggests related items and never establishes ownership. Keep one private detail back to verify ownership during a claim.",
              )}
            </Text>
          </View>
        </FadeInView>
      </View>
    </View>
  );
}

function useDiscoveryStyles(c: ThemeColors) {
  return useMemo(
    () =>
      StyleSheet.create({
        heroBento: {
          backgroundColor: c.card,
          borderRadius: radius.card,
          borderWidth: 1,
          borderColor: c.line,
          padding: 28,
          gap: 14,
          justifyContent: "space-between",
        },
        heroSerif: {
          fontFamily: font.serif,
          fontSize: 36,
          lineHeight: 42,
          fontWeight: "600",
          letterSpacing: -0.9,
          color: c.ink,
        },
        overviewBento: {
          backgroundColor: c.card,
          borderRadius: radius.card,
          borderWidth: 1,
          borderColor: c.line,
          padding: 18,
          gap: 14,
          justifyContent: "space-between",
        },
        bentoKicker: {
          fontSize: 11,
          lineHeight: 15,
          fontWeight: "600",
          letterSpacing: 0.9,
          color: c.muted,
        },
        bentoGrid: {
          flexDirection: "row",
          flexWrap: "wrap",
          gap: 10,
        },
        bentoTile: {
          width: "48%",
          flexGrow: 1,
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.line,
          borderRadius: 8,
          padding: 13,
          gap: 12,
        },
        tileLabel: {
          fontSize: 12,
          lineHeight: 16,
          fontWeight: "500",
          color: c.muted,
        },
        tileNumber: {
          fontFamily: font.mono,
          fontSize: 22,
          lineHeight: 26,
          fontWeight: "600",
          color: c.ink,
        },
        searchBar: {
          flexDirection: "row",
          alignItems: "center",
          backgroundColor: c.card,
          borderWidth: 1,
          borderColor: c.line,
          borderRadius: radius.control,
          paddingVertical: 5,
          paddingLeft: 13,
          paddingRight: 5,
          gap: 8,
        },
        searchInput: {
          flex: 1.6,
          minWidth: 0,
          fontSize: 13.5,
          lineHeight: 20,
          color: c.ink,
          paddingVertical: 6,
        },
        kbdBox: {
          paddingHorizontal: 6,
          paddingVertical: 2,
          borderRadius: 4,
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.line,
        },
        kbdText: {
          fontFamily: font.mono,
          fontSize: 11,
          color: c.muted,
        },
        barDivider: {
          width: 1,
          height: 18,
          backgroundColor: c.line,
        },
        areaInput: {
          width: 116,
          minWidth: 0,
          fontSize: 13,
          lineHeight: 18,
          color: c.ink,
          paddingHorizontal: 4,
          paddingVertical: 6,
        },
        squareAction: {
          width: 34,
          height: 34,
          borderRadius: radius.sm,
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.line,
          alignItems: "center",
          justifyContent: "center",
        },
        aiButton: {
          height: 34,
          paddingHorizontal: 11,
          borderRadius: radius.sm,
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.inputLine,
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
        },
        aiButtonText: {
          fontSize: 12.5,
          fontWeight: "600",
          color: c.ink,
        },
        goButton: {
          height: 34,
          paddingHorizontal: 14,
          borderRadius: radius.sm,
          backgroundColor: c.green,
          alignItems: "center",
          justifyContent: "center",
        },
        goButtonText: {
          fontSize: 12.5,
          fontWeight: "600",
          color: c.onPrimary,
        },
        photoBar: {
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          gap: space.md,
          backgroundColor: c.card,
          borderRadius: radius.card,
          padding: space.md,
          borderWidth: 1,
          borderColor: c.line,
        },
        kindTab: {
          height: 30,
          paddingHorizontal: 11,
          borderRadius: 5,
          borderWidth: 1,
          borderColor: "transparent",
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
        },
        topicTag: {
          height: 28,
          paddingHorizontal: 10,
          borderRadius: 5,
          backgroundColor: c.card,
          borderWidth: 1,
          borderColor: c.line,
          alignItems: "center",
          justifyContent: "center",
        },
        clearBtn: {
          height: 26,
          paddingHorizontal: 9,
          borderRadius: 5,
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.line,
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
        },
        sidebarCard: {
          backgroundColor: c.card,
          borderRadius: radius.card,
          borderWidth: 1,
          borderColor: c.line,
          padding: 12,
          paddingTop: 16,
          gap: 10,
        },
      }),
    [c],
  );
}
