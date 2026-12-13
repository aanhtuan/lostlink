import { useEffect, useRef, useState, type ComponentRef } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { api, rpc, type Report } from "../src/client";
import { Icon } from "../src/icons";
import { breakpoints, radius, space, useTheme } from "../src/theme";
import {
  Button,
  Card,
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
type Group = { area: string; reports: Report[] };
type Stage = "story" | "review" | "results";

function localDay() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10);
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
  const busy = interpretation.busy || lookup.busy;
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

  async function search(broadenArea = false) {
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
      const base = new Date(`${date}T00:00:00`);
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(base.getTime()) ||
        new Date(base.getTime() - base.getTimezoneOffset() * 60_000)
          .toISOString()
          .slice(0, 10) !== date
      ) {
        setTimeOpen(true);
        throw new Error(
          tr(
            "Nhập ngày theo dạng NĂM-THÁNG-NGÀY.",
            "Enter a valid date in YYYY-MM-DD format.",
          ),
        );
      }
      lower = new Date(`${date}T${start || "00:00"}:00`).toISOString();
      if (end) upper = new Date(`${date}T${end}:00`).toISOString();
      else {
        base.setDate(base.getDate() + 1);
        upper = base.toISOString();
      }
    }
    const distinct = broadenArea ? [] : distinctStops(places);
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
                          ? tr("Ví dụ: Duy Tân", "E.g. Duy Tan")
                          : undefined
                      }
                      onChangeText={(value) =>
                        setPlaces((current) =>
                          current.map((p, i) => (i === index ? value : p)),
                        )
                      }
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
                    onPress={() => setPlaces((current) => [...current, ""])}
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
              <ErrorText error={lookup.error} />
              <View style={s.separator} />
              <View style={s.row}>
                <Button
                  title={tr("Tìm đồ nhặt được", "Find matching reports")}
                  icon="search"
                  loading={lookup.busy}
                  minHeight={48}
                  onPress={() => lookup.run(search)}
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
              {groups?.map(({ area, reports }) => (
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
                {matchCount === 0 &&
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
