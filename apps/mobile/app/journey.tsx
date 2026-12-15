import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import {
  Platform,
  Linking,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { api, rpc, type Report } from "../src/client";
import { JourneyMap } from "../src/JourneyMap";
import { LandmarkPanel } from "../src/LandmarkPanel";
import { googleDirectionsUrl, type RouteOption } from "../src/journeyGeo";
import {
  resolveLandmark,
  searchDistanceLabel,
  type Landmark,
  type LandmarkRadius,
} from "../src/journeyPlaces";
import { Icon } from "../src/icons";
import { breakpoints, radius, space, useTheme } from "../src/theme";
import {
  Button,
  Card,
  Chips,
  ErrorText,
  Field,
  Gate,
  Page,
  ReportList,
  useAction,
  useI18n,
  useStyles,
} from "../src/ui";

type Draft = {
  item: string;
  places: string[];
  day: string;
  from_time: string;
  until_time: string;
  source: "llm" | "rules";
};
type Match = "route" | "alternate" | "nearby" | "area";
type Group = { area: string; reports: Report[]; match?: Match };
type SpatialReport = Report & { match_type: Match };
type TravelMode = "DRIVE" | "TWO_WHEEL" | "WALK";
type Corridor = 150 | 300 | 1000 | 2000;
type SearchScope =
  | { type: "route"; radius: Corridor }
  | { type: "landmark"; radius: LandmarkRadius; landmark: Landmark };
type Stage = "story" | "review" | "results";

function localDay() {
  return new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
}

function distinctStops(places: string[]) {
  return [
    ...new Map(
      places
        .map((place) => place.trim())
        .filter(Boolean)
        .map((place) => [place.toLowerCase(), place]),
    ).values(),
  ];
}

export default function Journey() {
  return (
    <Gate>
      <JourneyForm />
    </Gate>
  );
}

function JourneyForm() {
  const { tr } = useI18n();
  const s = useStyles();
  const { colors: c } = useTheme();
  const { width } = useWindowDimensions();
  const compact = width < breakpoints.tablet;
  const pairedFields = width >= breakpoints.mobile;
  const interpretation = useAction();
  const lookup = useAction();
  const directions = useAction();
  const locate = useAction();
  const busy =
    interpretation.busy || lookup.busy || directions.busy || locate.busy;
  const [story, setStory] = useState("");
  const [item, setItem] = useState("");
  const [places, setPlaces] = useState([""]);
  const [day, setDay] = useState("");
  const [from, setFrom] = useState("");
  const [until, setUntil] = useState("");
  const [estimated, setEstimated] = useState<{ from: string; until: string }>();
  const [stage, setStage] = useState<Stage>("story");
  const [timeOpen, setTimeOpen] = useState(false);
  const previousStage = useRef(stage);
  const stageTitle = useRef<ComponentRef<typeof View>>(null);
  const [notice, setNotice] = useState("");
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [mode, setMode] = useState<TravelMode>("DRIVE");
  const [routes, setRoutes] = useState<RouteOption[]>([]);
  const [chosen, setChosen] = useState(0);
  const [mapReady, setMapReady] = useState(false);
  const [includeAlternates, setIncludeAlternates] = useState(false);
  const [searchedRadius, setSearchedRadius] = useState<Corridor>();
  const [chosenStop, setChosenStop] = useState("");
  const [resolved, setResolved] = useState<{
    name: string;
    landmark: Landmark;
  }>();
  const [landmarkRadius, setLandmarkRadius] = useState<LandmarkRadius>(300);
  const [landmarkLookup, setLandmarkLookup] = useState(false);
  const [scannedLandmark, setScannedLandmark] = useState<{
    label: string;
    radius: LandmarkRadius;
  }>();
  const nextRouteRadius =
    searchedRadius === 150
      ? 300
      : searchedRadius === 300
        ? 1000
        : searchedRadius === 1000
          ? 2000
          : undefined;
  const nextLandmarkRadius =
    scannedLandmark?.radius === 300
      ? 500
      : scannedLandmark?.radius === 500
        ? 1000
        : scannedLandmark?.radius === 1000
          ? 2000
          : undefined;
  const stops = distinctStops(places);
  const activeStop = stops.includes(chosenStop) ? chosenStop : stops[0];
  const landmark =
    resolved?.name === activeStop ? resolved?.landmark : undefined;
  const selectedRoute = routes[chosen];
  const alternatePaths = useMemo(
    () =>
      includeAlternates && routes.length > 1
        ? routes.flatMap((route, index) =>
            index === chosen ? [] : [route.path],
          )
        : undefined,
    [chosen, includeAlternates, routes],
  );
  const canPreview = Platform.OS === "web" && stops.length >= 2;

  function clearRoutes() {
    setRoutes([]);
    setChosen(0);
    setMapReady(false);
    directions.setError("");
  }

  function clearLandmark() {
    setResolved(undefined);
    setLandmarkRadius(300);
    setLandmarkLookup(false);
    lookup.setError("");
    locate.setError("");
  }

  async function locateStop() {
    if (!activeStop) return;
    clearLandmark();
    setResolved({
      name: activeStop,
      landmark: await resolveLandmark(activeStop),
    });
  }

  async function previewRoutes() {
    clearRoutes();
    const response = await api("/journey/route", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stops: distinctStops(places), mode }),
    });
    const result: { routes: RouteOption[] } = await response.json();
    setRoutes(result.routes);
  }

  useEffect(() => {
    if (previousStage.current === stage) return;
    previousStage.current = stage;
    if (Platform.OS === "web") stageTitle.current?.focus();
  }, [stage]);

  function openManual() {
    interpretation.setError("");
    lookup.setError("");
    setStage("review");
  }

  async function interpret() {
    setGroups(null);
    clearRoutes();
    setChosenStop("");
    clearLandmark();
    setNotice("");
    lookup.setError("");
    const result = await api("/journey/interpret", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ story: story.trim(), reference_date: localDay() }),
    });
    const draft: Draft = await result.json();
    setItem(draft.item);
    setPlaces(draft.places.length ? draft.places : [""]);
    setDay(draft.day);
    setFrom(draft.day ? draft.from_time : "");
    setUntil(draft.day ? draft.until_time : "");
    setEstimated(
      !draft.day && draft.from_time
        ? { from: draft.from_time, until: draft.until_time }
        : undefined,
    );
    setTimeOpen(false);
    setNotice(
      draft.source === "llm"
        ? tr(
            "Đã điền gợi ý từ lời kể. Kiểm tra lại trước khi tìm.",
            "Suggestions are filled in. Review them before searching.",
          )
        : tr(
            "Đã tách bằng từ khóa. Bạn có thể bổ sung những chỗ còn thiếu.",
            "Keyword suggestions are ready. Fill in any missing details.",
          ),
    );
    setStage("review");
  }

  async function search(broadenArea = false, scope?: SearchScope) {
    setLandmarkLookup(scope?.type === "landmark");
    const query = item.trim();
    const date = day.trim();
    const start = from.trim();
    const end = until.trim();
    if (query.length < 2)
      throw new Error(
        tr("Nhập tên đồ vật cần tìm.", "Enter the item to look for."),
      );
    if ((start || end) && !date) {
      setTimeOpen(true);
      throw new Error(
        tr("Thêm ngày để lọc theo giờ.", "Enter a date to filter by time."),
      );
    }
    const validClock = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (
      (start && !validClock.test(start)) ||
      (end && !validClock.test(end)) ||
      (start && end && start >= end)
    ) {
      setTimeOpen(true);
      throw new Error(
        tr(
          "Nhập khoảng giờ hợp lệ, ví dụ 08:00 đến 13:00.",
          "Enter a valid time window, e.g. 08:00 to 13:00.",
        ),
      );
    }
    let lower: string | null = null;
    let upper: string | null = null;
    if (date) {
      const base = new Date(`${date}T00:00:00Z`);
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(base.getTime()) ||
        base.toISOString().slice(0, 10) !== date
      ) {
        setTimeOpen(true);
        throw new Error(
          tr(
            "Nhập ngày theo dạng NĂM-THÁNG-NGÀY.",
            "Enter a valid date in YYYY-MM-DD format.",
          ),
        );
      }
      lower = new Date(`${date}T${start || "00:00"}:00+07:00`).toISOString();
      if (end) upper = new Date(`${date}T${end}:00+07:00`).toISOString();
      else upper = new Date(base.getTime() + 17 * 3_600_000).toISOString();
    }
    const distinct = broadenArea ? [] : distinctStops(places);
    if (scope?.type === "landmark") {
      const { landmark, radius } = scope;
      const results = await rpc<SpatialReport[]>("journey_landmark_reports", {
        p_item: query,
        p_lat: landmark.point.lat,
        p_lng: landmark.point.lng,
        p_radius: radius,
        p_area_hint: landmark.area_hint,
        p_from: lower,
        p_until: upper,
      });
      const nearby: Group = {
        area: tr(
          `Trong bán kính ${searchDistanceLabel(radius)}`,
          `Within ${searchDistanceLabel(radius)}`,
        ),
        reports: results.filter((r) => r.match_type === "nearby"),
        match: "nearby",
      };
      const unpinned = results.filter((r) => r.match_type === "area");
      setGroups(
        unpinned.length
          ? [
              nearby,
              {
                area: tr("Có thể gần đây", "Possibly nearby"),
                reports: unpinned,
                match: "area",
              },
            ]
          : [nearby],
      );
      setSearchedRadius(undefined);
      setScannedLandmark({ label: landmark.label, radius });
      setStage("results");
      return;
    }
    if (scope?.type === "route" && selectedRoute) {
      const corridor = scope.radius;
      const results = await rpc<SpatialReport[]>(
        alternatePaths ? "journey_route_matches" : "journey_route_reports",
        {
          p_item: query,
          p_path: selectedRoute.path,
          p_areas: distinct,
          p_radius: corridor,
          p_day: date || null,
          p_preferred_from: start ? lower : null,
          p_preferred_until: end ? upper : null,
          ...(alternatePaths ? { p_alternates: alternatePaths } : {}),
        },
      );
      const routeGroups: Group[] = [
        {
          area: tr(
            `Dọc tuyến · ${searchDistanceLabel(corridor)}`,
            `Along route · ${searchDistanceLabel(corridor)}`,
          ),
          reports: results.filter((r) => r.match_type === "route"),
          match: "route",
        },
      ];
      if (alternatePaths) {
        routeGroups.push({
          area: tr("Gần tuyến có thể đã đi", "Near a possible route"),
          reports: results.filter((r) => r.match_type === "alternate"),
          match: "alternate",
        });
      }
      routeGroups.push({
        area: tr("Cùng khu vực", "Same area"),
        reports: results.filter((r) => r.match_type === "area"),
        match: "area",
      });
      setGroups(routeGroups);
      setSearchedRadius(corridor);
      setScannedLandmark(undefined);
      setStage("results");
      return;
    }
    const results = await Promise.all(
      (distinct.length ? distinct : [""]).map(async (area) => ({
        area,
        reports: await rpc<Report[]>("journey_found_reports", {
          p_item: query,
          p_area: area || null,
          p_from: lower,
          p_until: upper,
        }),
      })),
    );
    setGroups(results);
    setSearchedRadius(undefined);
    setScannedLandmark(undefined);
    setStage("results");
  }

  const example = tr(
    "Hôm qua mình ghé quán cà phê ở Duy Tân rồi đến Trường VKU. Đến trưa mới phát hiện mất tai nghe.",
    "Yesterday I stopped at a café on Duy Tan and then went to VKU. Around noon I noticed my earbuds were missing.",
  );
  const headings = {
    story: tr("Mô tả hành trình", "Describe your journey"),
    review: tr("Kiểm tra thông tin", "Review the details"),
    results: tr("Kết quả tìm kiếm", "Search results"),
  };
  const matchCount = new Set(
    groups?.flatMap(({ reports }) => reports.map(({ id }) => id)),
  ).size;
  const timeSummary = [day, [from, until].filter(Boolean).join("–")]
    .filter(Boolean)
    .join(" · ");
  const alternateLabel = tr(
    "Không nhớ rõ đường đã đi",
    "I don’t remember the exact route",
  );

  return (
    <Page title="" wide>
      <View style={layout.content} testID="journey-page">
        <View style={layout.intro}>
          <Text
            accessibilityRole="header"
            aria-level={1}
            style={[s.title, compact && layout.compactTitle]}
          >
            {tr("Tìm theo hành trình", "Search by journey")}
          </Text>
          <Text style={s.muted}>
            {tr(
              "Tìm tin nhặt được ở những nơi bạn đã ghé tại Đà Nẵng.",
              "Look for found items at the places you visited in Da Nang.",
            )}
          </Text>
        </View>
        <Card
          testID={
            stage === "story"
              ? "journey-story"
              : stage === "review"
                ? "journey-details"
                : "journey-results"
          }
        >
          <View style={layout.intro}>
            <View
              ref={stageTitle}
              accessibilityRole="header"
              aria-level={2}
              tabIndex={-1}
            >
              <Text style={s.h2}>{headings[stage]}</Text>
            </View>
            <Text style={s.muted}>
              {stage === "story"
                ? tr(
                    "Ghi lại món đồ bị mất, những nơi bạn đã ghé và thời gian bạn nhớ.",
                    "Include the item, the places you visited, and any time you remember.",
                  )
                : stage === "review"
                  ? tr(
                      "Để trống địa điểm nếu bạn muốn tìm trên toàn Đà Nẵng.",
                      "Leave the stops blank to search throughout Da Nang.",
                    )
                  : matchCount
                    ? tr(
                        `Tìm thấy ${matchCount} tin về “${item.trim()}”.`,
                        `Found ${matchCount} reports for “${item.trim()}”.`,
                      )
                    : tr(
                        `Chưa thấy tin về “${item.trim()}”. Thử sửa tên đồ, địa điểm hoặc bỏ lọc thời gian.`,
                        `No reports for “${item.trim()}”. Try editing the item or stops, or clearing the time filter.`,
                      )}
            </Text>
          </View>

          {stage === "story" && (
            <>
              <Field
                label={tr("Bạn đã đi đâu?", "Where did you go?")}
                value={story}
                maxLength={1200}
                editable={!busy}
                multiline
                onChangeText={setStory}
                style={[layout.storyField, !compact && layout.wideStoryField]}
                placeholder={tr(
                  "Ví dụ: Sáng mình ghé quán cà phê ở Duy Tân rồi tới trường…",
                  "E.g. I stopped at a café on Duy Tan, then went to school…",
                )}
              />
              <View style={layout.privacy}>
                <Icon name="shield" size={16} color={c.muted} />
                <Text style={s.muted}>
                  {tr(
                    "Lời kể không được đăng thành tin. Đừng nhập thông tin cá nhân.",
                    "Your story is not posted. Leave out personal information.",
                  )}
                </Text>
              </View>
              <ErrorText error={interpretation.error} />
              <View style={s.separator} />
              <View style={s.row}>
                <Button
                  title={tr("Tách lời kể", "Extract suggestions")}
                  icon="sparkles"
                  disabled={!story.trim()}
                  loading={interpretation.busy}
                  minHeight={48}
                  onPress={() => interpretation.run(interpret)}
                />
                <Button
                  secondary
                  title={tr("Điền thủ công", "Enter manually")}
                  disabled={busy}
                  minHeight={48}
                  onPress={openManual}
                />
                {(!story || story === example) && (
                  <Button
                    secondary
                    title={tr("Dùng lời kể mẫu", "Use sample story")}
                    disabled={busy}
                    minHeight={48}
                    onPress={() => setStory(example)}
                  />
                )}
              </View>
            </>
          )}

          {stage === "review" && (
            <>
              {Boolean(notice) && (
                <View
                  style={[layout.notice, { backgroundColor: c.emeraldSoft }]}
                >
                  <Icon name="checkCircle" size={16} color={c.emerald} />
                  <Text
                    accessibilityLiveRegion="polite"
                    style={[s.muted, { color: c.emerald }]}
                  >
                    {notice}
                  </Text>
                </View>
              )}
              <Field
                label={tr("Đồ bị mất", "Lost item")}
                value={item}
                maxLength={100}
                editable={!busy}
                onChangeText={setItem}
                style={layout.field}
              />
              <View
                style={[layout.fields, pairedFields && layout.pairedFields]}
              >
                {places.map((place, index) => (
                  <View key={index} style={pairedFields && layout.fill}>
                    <Field
                      label={tr(
                        `Điểm đã ghé ${index + 1}`,
                        `Stop ${index + 1}`,
                      )}
                      value={place}
                      maxLength={100}
                      editable={!busy}
                      style={layout.field}
                      placeholder={
                        index === 0
                          ? tr("Ví dụ: gần Cầu Rồng", "E.g. Dragon Bridge")
                          : undefined
                      }
                      onChangeText={(value) => {
                        clearRoutes();
                        clearLandmark();
                        setPlaces((current) =>
                          current.map((p, i) => (i === index ? value : p)),
                        );
                      }}
                    />
                  </View>
                ))}
              </View>
              {places.length < 3 && (
                <View style={s.row}>
                  <Button
                    secondary
                    icon="plus"
                    title={tr("Thêm điểm đã ghé", "Add a stop")}
                    disabled={busy}
                    minHeight={48}
                    onPress={() => {
                      clearRoutes();
                      setPlaces((current) => [...current, ""]);
                    }}
                  />
                </View>
              )}
              <View style={layout.fields}>
                <TimeToggle
                  expanded={timeOpen}
                  disabled={busy}
                  summary={timeSummary}
                  onPress={() => setTimeOpen((value) => !value)}
                />
                {estimated && !timeSummary && !timeOpen && (
                  <Text style={s.muted}>
                    {tr(
                      `Giờ gợi ý: ${estimated.from}–${estimated.until || "cuối ngày"}`,
                      `Suggested window: ${estimated.from}–${estimated.until || "end of day"}`,
                    )}
                  </Text>
                )}
                {timeOpen && (
                  <View style={layout.fields}>
                    <Field
                      label={tr("Ngày (không bắt buộc)", "Date (optional)")}
                      placeholder="YYYY-MM-DD"
                      maxLength={10}
                      value={day}
                      editable={!busy}
                      style={layout.field}
                      onChangeText={setDay}
                    />
                    <View
                      style={[
                        layout.fields,
                        pairedFields && layout.pairedFields,
                      ]}
                    >
                      <View style={pairedFields && layout.fill}>
                        <Field
                          label={tr(
                            "Từ giờ (không bắt buộc)",
                            "From (optional)",
                          )}
                          placeholder="HH:MM"
                          maxLength={5}
                          value={from}
                          editable={!busy}
                          style={layout.field}
                          onChangeText={setFrom}
                        />
                      </View>
                      <View style={pairedFields && layout.fill}>
                        <Field
                          label={tr(
                            "Đến giờ (không bắt buộc)",
                            "Until (optional)",
                          )}
                          placeholder="HH:MM"
                          maxLength={5}
                          value={until}
                          editable={!busy}
                          style={layout.field}
                          onChangeText={setUntil}
                        />
                      </View>
                    </View>
                    {estimated && (
                      <>
                        <Text style={s.muted}>
                          {tr(
                            `Giờ gợi ý: ${estimated.from}–${estimated.until || "cuối ngày"}. Thêm ngày để dùng khoảng giờ này.`,
                            `Suggested window: ${estimated.from}–${estimated.until || "end of day"}. Add a date to use it.`,
                          )}
                        </Text>
                        {Boolean(day.trim()) && (
                          <View style={s.row}>
                            <Button
                              secondary
                              title={tr(
                                "Dùng giờ gợi ý",
                                "Use suggested hours",
                              )}
                              disabled={busy}
                              minHeight={48}
                              onPress={() => {
                                setFrom(estimated.from);
                                setUntil(estimated.until);
                              }}
                            />
                          </View>
                        )}
                      </>
                    )}
                  </View>
                )}
              </View>
              <View style={s.separator} />
              {activeStop && (
                <>
                  <LandmarkPanel
                    stops={stops}
                    activeStop={activeStop}
                    landmark={landmark}
                    radius={landmarkRadius}
                    busy={busy}
                    locating={locate.busy}
                    searching={lookup.busy && landmarkLookup}
                    locateError={locate.error}
                    searchError={landmarkLookup ? lookup.error : ""}
                    onChoose={(stop) => {
                      clearLandmark();
                      setChosenStop(stop);
                    }}
                    onLocate={() => locate.run(locateStop)}
                    onSearch={(selected) =>
                      lookup.run(() =>
                        search(false, {
                          type: "landmark",
                          landmark: selected,
                          radius: landmarkRadius,
                        }),
                      )
                    }
                  />
                  <View style={s.separator} />
                </>
              )}
              <View style={layout.fields}>
                <Text accessibilityRole="header" aria-level={3} style={s.label}>
                  {tr("Tìm dọc tuyến đã đi", "Search along your route")}
                </Text>
                <Text style={s.muted}>
                  {Platform.OS === "web"
                    ? tr(
                        "Nhập điểm đi và điểm đến theo thứ tự. Dùng địa danh công cộng hoặc tọa độ; chỉ những điểm này được gửi đến dịch vụ bản đồ.",
                        "Enter your start and end in order. Use public landmarks or coordinates; only these stops are sent to the map service.",
                      )
                    : tr(
                        "Mở LostLink trên web để vẽ tuyến. Ở đây bạn có thể quét quanh mốc hoặc tìm theo khu vực.",
                        "Open LostLink on the web to draw your route. Here you can search around a landmark or by area.",
                      )}
                </Text>
                {canPreview && (
                  <>
                    <Chips
                      value={mode}
                      options={{
                        DRIVE: tr("Ô tô", "Driving"),
                        TWO_WHEEL: tr("Xe máy", "Motorbike"),
                        WALK: tr("Đi bộ", "Walking"),
                      }}
                      onChange={(value) => {
                        if (busy || value === mode) return;
                        clearRoutes();
                        setMode(
                          value === "WALK" || value === "TWO_WHEEL"
                            ? value
                            : "DRIVE",
                        );
                      }}
                    />
                    {!selectedRoute && (
                      <View style={s.row}>
                        <Button
                          secondary
                          minHeight={48}
                          loading={directions.busy}
                          disabled={lookup.busy || locate.busy}
                          title={tr("Vẽ tuyến đường", "Draw route")}
                          onPress={() => directions.run(previewRoutes)}
                        />
                      </View>
                    )}
                    <ErrorText error={directions.error} />
                    {selectedRoute && (
                      <>
                        <Chips
                          value={String(chosen)}
                          options={Object.fromEntries(
                            routes.map((route, index) => {
                              const distance = (
                                route.distance_m / 1000
                              ).toFixed(1);
                              return [
                                String(index),
                                tr(
                                  `Tuyến ${index + 1} · ${distance} km`,
                                  `Route ${index + 1} · ${distance} km`,
                                ),
                              ];
                            }),
                          )}
                          onChange={(value) => {
                            if (busy || Number(value) === chosen) return;
                            setMapReady(false);
                            setChosen(Number(value));
                          }}
                        />
                        {routes.length > 1 ? (
                          <View
                            style={[
                              layout.routeToggle,
                              {
                                borderColor: c.line,
                                backgroundColor: c.surface,
                              },
                            ]}
                          >
                            <View style={layout.fill}>
                              <Text style={s.label}>{alternateLabel}</Text>
                              <Text style={s.muted}>
                                {tr(
                                  "Dò thêm các tuyến khác giữa hai mốc.",
                                  "Also look along other routes between these stops.",
                                )}
                              </Text>
                            </View>
                            <Switch
                              accessibilityLabel={alternateLabel}
                              disabled={busy}
                              value={includeAlternates}
                              onValueChange={(value) => {
                                setMapReady(false);
                                setIncludeAlternates(value);
                              }}
                            />
                          </View>
                        ) : (
                          <Text style={s.muted}>
                            {tr(
                              "Bản đồ chỉ đề xuất một tuyến cho các mốc và phương tiện này.",
                              "The map found one route for these stops and travel mode.",
                            )}
                          </Text>
                        )}
                        <JourneyMap
                          key={chosen}
                          label={tr(
                            "Tuyến đường dùng để tìm",
                            "Route used for search",
                          )}
                          path={selectedRoute.path}
                          alternatePaths={alternatePaths}
                          stops={selectedRoute.stops}
                          onReady={setMapReady}
                        />
                        <Text style={s.muted}>
                          {alternatePaths
                            ? tr(
                                "Nét liền là tuyến đang chọn. Nét đứt là các tuyến có thể đã đi. LostLink dò trong 150 m quanh từng tuyến.",
                                "The solid line is your selected route. Dashed lines are possible routes. LostLink checks within 150 m of each route.",
                              )
                            : tr(
                                "Kiểm tra các điểm đánh số trên bản đồ. Bạn có thể sửa hoặc thêm mốc nếu tuyến chưa đúng. LostLink dò trong 150 m quanh đường xanh.",
                                "Check the numbered stops on the map. Edit or add a stop if the route differs. LostLink checks within 150 m of the blue line.",
                              )}
                        </Text>
                        <Text style={s.muted}>
                          {tr(
                            "LostLink dò trên tuyến đang hiển thị. Nếu mở Google Maps, ứng dụng đó có thể đề xuất tuyến khác.",
                            "LostLink searches the route shown here. Google Maps may suggest a different route.",
                          )}
                        </Text>
                        <View style={s.row}>
                          <Button
                            title={
                              alternatePaths
                                ? tr(
                                    `Tìm trên ${routes.length} tuyến`,
                                    `Search ${routes.length} routes`,
                                  )
                                : tr(
                                    "Dùng tuyến này và tìm",
                                    "Use this route and search",
                                  )
                            }
                            icon="search"
                            minHeight={48}
                            disabled={!mapReady || locate.busy || lookup.busy}
                            loading={lookup.busy && !landmarkLookup}
                            onPress={() =>
                              lookup.run(() =>
                                search(false, { type: "route", radius: 150 }),
                              )
                            }
                          />
                          <Button
                            secondary
                            minHeight={48}
                            disabled={busy}
                            title={tr(
                              "Mở trong Google Maps",
                              "Open in Google Maps",
                            )}
                            onPress={() =>
                              directions.run(() =>
                                Linking.openURL(
                                  googleDirectionsUrl(
                                    selectedRoute.stops,
                                    mode,
                                  ),
                                ),
                              )
                            }
                          />
                        </View>
                      </>
                    )}
                  </>
                )}
              </View>
              <ErrorText
                error={landmarkLookup && activeStop ? "" : lookup.error}
              />
              <View style={s.separator} />
              <View style={s.row}>
                <Button
                  title={
                    selectedRoute || landmark
                      ? tr("Tìm theo khu vực", "Search by area")
                      : tr("Tìm đồ nhặt được", "Find matching reports")
                  }
                  secondary={Boolean(selectedRoute || landmark)}
                  icon="search"
                  disabled={directions.busy || locate.busy || lookup.busy}
                  loading={lookup.busy && !selectedRoute && !landmarkLookup}
                  minHeight={48}
                  onPress={() => lookup.run(() => search())}
                />
                <Button
                  secondary
                  title={tr("Sửa lời kể", "Edit story")}
                  disabled={busy}
                  minHeight={48}
                  onPress={() => setStage("story")}
                />
              </View>
            </>
          )}

          {stage === "results" && (
            <>
              {scannedLandmark && (
                <Text accessibilityLiveRegion="polite" style={s.label}>
                  {tr(
                    `Quanh ${scannedLandmark.label}`,
                    `Near ${scannedLandmark.label}`,
                  )}
                </Text>
              )}
              {groups?.map(({ area, reports, match }) => (
                <View
                  key={area}
                  style={[
                    layout.fields,
                    layout.resultGroup,
                    { borderTopColor: c.line },
                  ]}
                >
                  <View style={s.row}>
                    <Icon name="pin" size={16} color={c.muted} />
                    <Text
                      accessibilityRole="header"
                      aria-level={3}
                      style={s.label}
                    >
                      {area || tr("Toàn Đà Nẵng", "All of Da Nang")}
                    </Text>
                    <Text style={s.muted}>
                      {tr(`${reports.length} tin`, `${reports.length} reports`)}
                    </Text>
                  </View>
                  {match === "area" && (
                    <Text style={s.muted}>
                      {scannedLandmark
                        ? tr(
                            "Các tin này khớp tên khu vực nhưng chưa có ghim để đo khoảng cách.",
                            "These reports match the area name but have no pin to measure distance.",
                          )
                        : tr(
                            "Các tin này chưa có ghim để đo khoảng cách đến tuyến.",
                            "These reports have no pin to measure distance from the route.",
                          )}
                    </Text>
                  )}
                  {match === "alternate" && (
                    <Text style={s.muted}>
                      {tr(
                        "Tin ở gần tuyến nét đứt và nằm ngoài phạm vi của tuyến đang chọn.",
                        "These reports are near a dashed route and outside the selected route’s search distance.",
                      )}
                    </Text>
                  )}
                  {(match === "route" ||
                    match === "alternate" ||
                    match === "nearby") &&
                    !reports.length && (
                      <Text style={s.muted}>
                        {tr(
                          "Chưa có tin phù hợp trong phạm vi này.",
                          "No matching reports within this distance.",
                        )}
                      </Text>
                    )}
                  {reports.length > 0 && (
                    <ReportList
                      reports={reports}
                      columns={!compact && reports.length > 1 ? 2 : 1}
                    />
                  )}
                </View>
              ))}
              <ErrorText error={lookup.error} />
              <View style={s.row}>
                {nextRouteRadius && (
                  <Button
                    secondary
                    minHeight={48}
                    loading={lookup.busy}
                    title={tr(
                      `Mở rộng lên ${searchDistanceLabel(nextRouteRadius)}`,
                      `Expand to ${searchDistanceLabel(nextRouteRadius)}`,
                    )}
                    onPress={() =>
                      lookup.run(() =>
                        search(false, {
                          type: "route",
                          radius: nextRouteRadius,
                        }),
                      )
                    }
                  />
                )}
                {nextLandmarkRadius && landmark && (
                  <Button
                    secondary
                    minHeight={48}
                    loading={lookup.busy}
                    title={tr(
                      `Mở rộng lên ${searchDistanceLabel(nextLandmarkRadius)}`,
                      `Expand to ${searchDistanceLabel(nextLandmarkRadius)}`,
                    )}
                    onPress={() =>
                      lookup.run(async () => {
                        await search(false, {
                          type: "landmark",
                          landmark,
                          radius: nextLandmarkRadius,
                        });
                        setLandmarkRadius(nextLandmarkRadius);
                      })
                    }
                  />
                )}
                {searchedRadius && !includeAlternates && routes.length > 1 && (
                  <Button
                    secondary
                    minHeight={48}
                    disabled={lookup.busy}
                    title={tr(
                      "Xem các tuyến có thể đã đi",
                      "Review possible routes",
                    )}
                    onPress={() => {
                      setMapReady(false);
                      setIncludeAlternates(true);
                      setStage("review");
                    }}
                  />
                )}
                {!searchedRadius &&
                  !scannedLandmark &&
                  matchCount === 0 &&
                  groups?.some(({ area }) => Boolean(area)) && (
                    <Button
                      title={tr(
                        "Tìm trong toàn Đà Nẵng",
                        "Search all of Da Nang",
                      )}
                      icon="pin"
                      minHeight={48}
                      loading={lookup.busy}
                      onPress={() => lookup.run(() => search(true))}
                    />
                  )}
                <Button
                  secondary
                  title={tr("Sửa thông tin tìm kiếm", "Edit search details")}
                  icon="arrowLeft"
                  minHeight={48}
                  disabled={lookup.busy}
                  onPress={() => setStage("review")}
                />
              </View>
            </>
          )}
        </Card>
      </View>
    </Page>
  );
}

function TimeToggle({
  expanded,
  disabled,
  summary,
  onPress,
}: {
  expanded: boolean;
  disabled: boolean;
  summary: string;
  onPress: () => void;
}) {
  const { tr } = useI18n();
  const s = useStyles();
  const { colors: c } = useTheme();
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tr("Lọc theo thời gian", "Filter by time")}
      accessibilityHint={summary || undefined}
      accessibilityState={{ expanded, disabled }}
      disabled={disabled}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [
        layout.timeToggle,
        {
          borderColor: c.inputLine,
          backgroundColor: hovered || pressed ? c.surfaceHover : c.surface,
        },
        focused && { outlineWidth: 2, outlineColor: c.focus, outlineOffset: 2 },
        disabled && { opacity: 0.55 },
      ]}
    >
      <Icon name="calendar" size={16} color={c.muted} />
      <View style={layout.fill}>
        <Text style={s.label}>
          {tr("Lọc theo thời gian", "Filter by time")}
        </Text>
        <Text style={s.muted}>
          {summary || tr("Không bắt buộc", "Optional")}
        </Text>
      </View>
      <View style={{ transform: [{ rotate: expanded ? "-90deg" : "90deg" }] }}>
        <Icon name="chevronRight" size={14} color={c.muted} />
      </View>
    </Pressable>
  );
}

const layout = StyleSheet.create({
  content: { width: "100%", maxWidth: 960, alignSelf: "center", gap: space.xl },
  intro: { gap: space.xs },
  compactTitle: { fontSize: 26, lineHeight: 32 },
  storyField: { minHeight: 128, fontSize: 15, lineHeight: 23 },
  wideStoryField: { minHeight: 168 },
  field: { minHeight: 48 },
  privacy: { flexDirection: "row", alignItems: "center", gap: space.sm },
  notice: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.control,
  },
  fields: { gap: space.md },
  pairedFields: { flexDirection: "row" },
  fill: { flex: 1, minWidth: 0 },
  resultGroup: { paddingTop: space.md, borderTopWidth: 1 },
  routeToggle: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderWidth: 1,
    borderRadius: radius.control,
  },
  timeToggle: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderWidth: 1,
    borderRadius: radius.control,
  },
});
