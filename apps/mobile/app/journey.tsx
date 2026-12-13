import { useEffect, useRef, useState, type ComponentRef } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { api, rpc, type Report } from "../src/client";
import { Icon } from "../src/icons";
import { breakpoints, font, radius, space, useTheme } from "../src/theme";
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
const stages: Stage[] = ["story", "review", "results"];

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
  const sideBySide = width >= breakpoints.desktop;
  const narrowPhone = width < 375;
  const pairedHours = width >= breakpoints.mobile;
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
            "AI đã tách lời kể. Kiểm tra lại trước khi tìm.",
            "AI extracted suggestions. Review them before searching.",
          )
        : tr(
            "Đã tách bằng từ khóa. Bạn có thể bổ sung những chỗ còn thiếu.",
            "Keyword suggestions are ready. Fill in any missing details.",
          ),
    );
    setStage("review");
  }

  async function search() {
    setGroups(null);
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
    const distinct = distinctStops(places);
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

  const labels = {
    story: tr("Kể lại", "Your story"),
    review: tr("Kiểm tra", "Review"),
    results: tr("Kết quả", "Results"),
  };
  const headings = {
    story: tr("Kể lại những nơi bạn đã ghé", "Tell us where you went"),
    review: tr("Kiểm tra trước khi tìm", "Review before searching"),
    results: tr("Kết quả tìm kiếm", "Search results"),
  };
  const example = tr(
    "Hôm qua mình ghé quán cà phê ở Duy Tân rồi đến Trường VKU. Đến trưa mới phát hiện mất tai nghe.",
    "Yesterday I stopped at a café on Duy Tan and then went to VKU. Around noon I noticed my earbuds were missing.",
  );
  const stops = distinctStops(places);
  const timeSummary = [day, [from, until].filter(Boolean).join("–")]
    .filter(Boolean)
    .join(" · ");
  const matchCount = new Set(
    groups?.flatMap(({ reports }) => reports.map(({ id }) => id)),
  ).size;

  return (
    <Page title="" wide>
      <View style={layout.pageIntro}>
        <Text
          accessibilityRole="header"
          aria-level={1}
          style={[s.title, sideBySide ? layout.title : layout.compactTitle]}
        >
          {tr("Tìm theo hành trình", "Search by journey")}
        </Text>
        <Text style={[s.muted, layout.introText]}>
          {tr(
            "Tìm tin nhặt được ở những nơi bạn đã ghé tại Đà Nẵng.",
            "Look for found items at the places you visited in Da Nang.",
          )}
        </Text>
      </View>
      <Card style={[layout.workbench, sideBySide && layout.wideWorkbench]}>
        <View style={layout.main}>
          <View
            style={[
              layout.steps,
              narrowPhone && layout.compactSteps,
              { borderBottomColor: c.line },
            ]}
            role="group"
            accessibilityLabel={tr(
              `Bước ${stages.indexOf(stage) + 1} trên ${stages.length}: ${labels[stage]}`,
              `Step ${stages.indexOf(stage) + 1} of ${stages.length}: ${labels[stage]}`,
            )}
          >
            {stages.map((step, index) => {
              const active = step === stage;
              const done = index < stages.indexOf(stage);
              return (
                <View
                  key={step}
                  aria-hidden
                  style={[
                    layout.step,
                    narrowPhone && layout.compactStep,
                    active && { borderBottomColor: c.ink },
                  ]}
                >
                  <View
                    style={[
                      layout.stepNumber,
                      {
                        backgroundColor: active
                          ? c.ink
                          : done
                            ? c.emeraldSoft
                            : c.surface,
                      },
                    ]}
                  >
                    {done ? (
                      <Icon name="check" color={c.emerald} size={13} />
                    ) : (
                      <Text
                        style={[
                          layout.numberText,
                          { color: active ? c.onPrimary : c.muted },
                        ]}
                      >
                        {index + 1}
                      </Text>
                    )}
                  </View>
                  <Text style={[active ? s.label : s.muted, layout.stepLabel]}>
                    {labels[step]}
                  </Text>
                </View>
              );
            })}
          </View>
          <View
            testID={
              stage === "story"
                ? "journey-story"
                : stage === "review"
                  ? "journey-details"
                  : "journey-results"
            }
            style={[
              layout.stage,
              narrowPhone && layout.compactStage,
              sideBySide && layout.desktopStage,
            ]}
          >
            <View style={layout.sectionIntro}>
              <View
                ref={stageTitle}
                accessibilityRole="header"
                aria-level={2}
                tabIndex={-1}
              >
                <Text style={[s.h2, layout.stageTitle]}>{headings[stage]}</Text>
              </View>
              {stage === "story" && (
                <Text style={[s.muted, layout.sectionDescription]}>
                  {tr(
                    "Kể ngắn gọn về món đồ, những nơi bạn đến và lúc bạn phát hiện mất.",
                    "Briefly describe the item, the places you visited, and when you noticed it was missing.",
                  )}
                </Text>
              )}
              {stage === "review" && (
                <Text
                  accessibilityLiveRegion="polite"
                  style={[s.muted, layout.sectionDescription]}
                >
                  {notice ||
                    tr(
                      "Điền phần bạn nhớ. Điểm đã ghé và thời gian đều có thể để trống.",
                      "Enter what you remember. Stops and times can be left blank.",
                    )}
                </Text>
              )}
              {stage === "results" && (
                <Text
                  accessibilityLiveRegion="polite"
                  style={[s.muted, layout.sectionDescription]}
                >
                  {matchCount
                    ? tr(
                        `Tìm thấy ${matchCount} tin về “${item.trim()}”.`,
                        `Found ${matchCount} reports for “${item.trim()}”.`,
                      )
                    : tr(
                        `Chưa thấy tin về “${item.trim()}”. Thử sửa tên đồ, địa điểm hoặc bỏ lọc thời gian.`,
                        `No reports for “${item.trim()}”. Try editing the item or stops, or clearing the time filter.`,
                      )}
                </Text>
              )}
            </View>
            {stage === "story" && (
              <>
                <View style={layout.storyEditor}>
                  <Field
                    label={tr("Bạn đã đi đâu?", "Where did you go?")}
                    value={story}
                    multiline
                    editable={!busy}
                    maxLength={1200}
                    onChangeText={setStory}
                    style={[
                      layout.storyInput,
                      narrowPhone && layout.compactStoryInput,
                      sideBySide && layout.desktopStoryInput,
                    ]}
                    placeholder={tr(
                      "Ví dụ: Sáng mình ghé quán cà phê ở Duy Tân rồi tới trường…",
                      "E.g. In the morning I stopped at a café on Duy Tan and then went to school…",
                    )}
                  />
                  <View style={layout.editorTools}>
                    {(!story || story === example) && (
                      <JourneyAction
                        label={tr("Dùng lời kể mẫu", "Use sample story")}
                        onPress={() => setStory(example)}
                      />
                    )}
                    <Text style={[s.muted, layout.count]}>
                      {story.length}/1200
                    </Text>
                  </View>
                </View>
                <ErrorText error={interpretation.error} />
                <View style={layout.actions}>
                  <Button
                    title={tr("Tách lời kể", "Extract suggestions")}
                    icon="sparkles"
                    disabled={!story.trim() || lookup.busy}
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
                </View>
                <View style={[layout.privacy, { borderTopColor: c.line }]}>
                  <Icon name="shield" size={16} color={c.muted} />
                  <Text style={s.muted}>
                    {tr(
                      "Lời kể không được đăng thành tin. Tránh nhập thông tin cá nhân.",
                      "Your story is not posted. Leave out personal information.",
                    )}
                  </Text>
                </View>
              </>
            )}
            {stage === "review" && (
              <>
                <Field
                  label={tr("Đồ bị mất", "Lost item")}
                  value={item}
                  maxLength={100}
                  editable={!busy}
                  onChangeText={setItem}
                  style={layout.input}
                  placeholder={tr(
                    "Ví dụ: Tai nghe Bluetooth",
                    "E.g. Bluetooth earbuds",
                  )}
                />
                <View style={layout.stopFields}>
                  {places.map((place, index) => (
                    <View style={layout.stopField} key={index}>
                      <View
                        aria-hidden
                        style={[
                          layout.stopMarker,
                          { backgroundColor: c.emeraldSoft },
                        ]}
                      >
                        <Text style={[layout.numberText, { color: c.emerald }]}>
                          {index + 1}
                        </Text>
                      </View>
                      <View style={layout.fieldBody}>
                        <Field
                          label={tr(
                            `Điểm đã ghé ${index + 1}`,
                            `Stop ${index + 1}`,
                          )}
                          value={place}
                          maxLength={100}
                          editable={!busy}
                          style={layout.input}
                          onChangeText={(value) =>
                            setPlaces((current) =>
                              current.map((p, i) => (i === index ? value : p)),
                            )
                          }
                          placeholder={tr(
                            "Ví dụ: Duy Tân hoặc Hòa Cường",
                            "E.g. Duy Tan or Hoa Cuong",
                          )}
                        />
                      </View>
                    </View>
                  ))}
                  {places.length < 3 && (
                    <View style={layout.indent}>
                      <JourneyAction
                        label={tr("Thêm điểm đã ghé", "Add a stop")}
                        icon="plus"
                        disabled={busy}
                        onPress={() => setPlaces((current) => [...current, ""])}
                      />
                    </View>
                  )}
                </View>
                {estimated && (
                  <Text style={s.muted}>
                    {tr(
                      `Giờ gợi ý: ${estimated.from}–${estimated.until || "cuối ngày"}. Thêm ngày nếu muốn dùng khoảng giờ này.`,
                      `Suggested window: ${estimated.from}–${estimated.until || "end of day"}. Add a date to use it.`,
                    )}
                  </Text>
                )}
                <View style={[layout.timeSection, { borderColor: c.line }]}>
                  <JourneyAction
                    label={tr("Lọc theo thời gian", "Filter by time")}
                    icon="calendar"
                    expanded={timeOpen}
                    onPress={() => setTimeOpen(!timeOpen)}
                  />
                  {!timeOpen && Boolean(timeSummary) && (
                    <Text style={[s.muted, layout.timePreview]}>
                      {timeSummary}
                    </Text>
                  )}
                  {timeOpen && (
                    <View style={layout.timeFields}>
                      <Field
                        label={tr("Ngày (không bắt buộc)", "Date (optional)")}
                        placeholder="YYYY-MM-DD"
                        maxLength={10}
                        value={day}
                        editable={!busy}
                        style={layout.input}
                        onChangeText={setDay}
                      />
                      <View
                        style={[
                          layout.timeFields,
                          pairedHours && layout.hourRow,
                        ]}
                      >
                        <View style={pairedHours && layout.fieldBody}>
                          <Field
                            label={tr(
                              "Từ giờ (không bắt buộc)",
                              "From (optional)",
                            )}
                            placeholder="HH:MM"
                            maxLength={5}
                            value={from}
                            editable={!busy}
                            style={layout.input}
                            onChangeText={setFrom}
                          />
                        </View>
                        <View style={pairedHours && layout.fieldBody}>
                          <Field
                            label={tr(
                              "Đến giờ (không bắt buộc)",
                              "Until (optional)",
                            )}
                            placeholder="HH:MM"
                            maxLength={5}
                            value={until}
                            editable={!busy}
                            style={layout.input}
                            onChangeText={setUntil}
                          />
                        </View>
                      </View>
                      {estimated && day.trim() && (
                        <JourneyAction
                          label={tr("Dùng giờ gợi ý", "Use suggested hours")}
                          disabled={busy}
                          onPress={() => {
                            setFrom(estimated.from);
                            setUntil(estimated.until);
                          }}
                        />
                      )}
                    </View>
                  )}
                </View>
                <ErrorText error={lookup.error} />
                <View style={layout.actions}>
                  <Button
                    title={tr("Tìm đồ nhặt được", "Find matching reports")}
                    icon="search"
                    loading={lookup.busy}
                    minHeight={48}
                    onPress={() => lookup.run(search)}
                  />
                  <Button
                    secondary
                    title={tr("Quay lại lời kể", "Back to your story")}
                    icon="arrowLeft"
                    disabled={busy}
                    minHeight={48}
                    onPress={() => setStage("story")}
                  />
                </View>
              </>
            )}
            {stage === "results" && (
              <>
                <View style={layout.resultGroups}>
                  {groups?.map(({ area, reports }) => (
                    <View
                      key={area}
                      style={[layout.resultGroup, { borderTopColor: c.line }]}
                    >
                      <View style={layout.groupHeading}>
                        <Icon name="pin" size={18} color={c.emerald} />
                        <Text
                          accessibilityRole="header"
                          aria-level={3}
                          style={s.h2}
                        >
                          {area || tr("Toàn Đà Nẵng", "All of Da Nang")}
                        </Text>
                        <Text style={s.muted}>
                          {tr(
                            `${reports.length} tin`,
                            `${reports.length} reports`,
                          )}
                        </Text>
                      </View>
                      {reports.length > 0 && (
                        <ReportList
                          reports={reports}
                          columns={sideBySide && reports.length > 1 ? 2 : 1}
                        />
                      )}
                    </View>
                  ))}
                </View>
                <View style={layout.actions}>
                  <Button
                    secondary
                    title={tr("Sửa thông tin tìm kiếm", "Edit search details")}
                    icon="arrowLeft"
                    minHeight={48}
                    onPress={() => setStage("review")}
                  />
                </View>
              </>
            )}
          </View>
        </View>
        {sideBySide && (
          <JourneyRail stage={stage} item={item.trim()} stops={stops} />
        )}
      </Card>
    </Page>
  );
}

function JourneyAction({
  label,
  onPress,
  icon,
  disabled = false,
  expanded,
}: {
  label: string;
  onPress: () => void;
  icon?: "plus" | "calendar";
  disabled?: boolean;
  expanded?: boolean;
}) {
  const { colors: c } = useTheme();
  const s = useStyles();
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, expanded }}
      disabled={disabled}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [
        layout.textAction,
        !disabled &&
          (pressed || hovered) && { backgroundColor: c.surfaceHover },
        focused && { outlineColor: c.focus, outlineWidth: 1, outlineOffset: 1 },
        disabled && { opacity: 0.45 },
      ]}
    >
      {icon && <Icon name={icon} size={16} color={c.ink} />}
      <Text style={s.label}>{label}</Text>
      {expanded !== undefined && (
        <View
          style={{ transform: [{ rotate: expanded ? "-90deg" : "90deg" }] }}
        >
          <Icon name="chevronRight" size={14} color={c.muted} />
        </View>
      )}
    </Pressable>
  );
}

function JourneyRail({
  stage,
  item,
  stops,
}: {
  stage: Stage;
  item: string;
  stops: string[];
}) {
  const { tr } = useI18n();
  const s = useStyles();
  const { colors: c } = useTheme();
  const showStops = stage !== "story" && stops.length > 0;
  return (
    <View
      style={[
        layout.rail,
        { backgroundColor: c.surface, borderLeftColor: c.line },
      ]}
    >
      <View style={layout.sectionIntro}>
        <View style={layout.railCity}>
          <Icon name="pin" size={16} color={c.emerald} />
          <Text style={[s.label, { color: c.emerald }]}>
            {tr("Đà Nẵng", "Da Nang")}
          </Text>
        </View>
        <Text
          accessibilityRole="header"
          aria-level={2}
          style={[s.h2, layout.railTitle]}
        >
          {tr("Phạm vi tìm kiếm", "Search area")}
        </Text>
      </View>
      {stage !== "story" && item ? (
        <View
          style={[
            layout.railItem,
            { borderColor: c.line, backgroundColor: c.card },
          ]}
        >
          <Icon name="package" size={20} color={c.muted} />
          <View style={layout.fieldBody}>
            <Text style={s.muted}>{tr("Đồ bị mất", "Lost item")}</Text>
            <Text style={[s.label, layout.railItemName]}>{item}</Text>
          </View>
        </View>
      ) : null}
      {showStops ? (
        <View>
          {stops.map((stop, index) => (
            <View key={index} style={layout.railStop}>
              {index < stops.length - 1 && (
                <View
                  aria-hidden
                  style={[
                    layout.railConnector,
                    { backgroundColor: c.emeraldBorder },
                  ]}
                />
              )}
              <View
                aria-hidden
                style={[layout.stopMarker, { backgroundColor: c.emeraldSoft }]}
              >
                <Text style={[layout.numberText, { color: c.emerald }]}>
                  {index + 1}
                </Text>
              </View>
              <Text style={[s.label, layout.railStopName]}>{stop}</Text>
            </View>
          ))}
        </View>
      ) : (
        <>
          <View
            aria-hidden
            style={[layout.diagram, { backgroundColor: c.emeraldSoft }]}
          >
            <Svg
              width="100%"
              height="100%"
              viewBox="0 0 260 132"
              preserveAspectRatio="xMidYMid slice"
            >
              <Path
                d="M-6 45H266 M-6 91H266 M38 -4V138 M100 -4V138 M162 -4V138 M224 -4V138 M-6 127L133 -6 M117 138L263 3"
                stroke={c.emeraldBorder}
                strokeWidth={1}
              />
              <Path
                d="M38 100H82Q100 100 100 82V66Q100 45 121 45H202"
                fill="none"
                stroke={c.emerald}
                strokeWidth={2}
                strokeDasharray="4 4"
              />
              <Circle
                cx={38}
                cy={100}
                r={6}
                fill={c.emeraldSoft}
                stroke={c.emerald}
                strokeWidth={2}
              />
              <Circle
                cx={100}
                cy={73}
                r={5}
                fill={c.emeraldSoft}
                stroke={c.emerald}
                strokeWidth={2}
              />
              <Circle cx={202} cy={45} r={8} fill={c.emerald} />
              <Circle cx={202} cy={45} r={3} fill={c.emeraldSoft} />
            </Svg>
          </View>
          <Text style={s.muted}>
            {stage === "story"
              ? tr(
                  "Các điểm bạn kể sẽ hiện ở đây để kiểm tra trước khi tìm.",
                  "The stops in your story will appear here for review.",
                )
              : tr(
                  "Không có điểm cụ thể. LostLink tìm trên toàn Đà Nẵng.",
                  "No specific stops. LostLink searches all of Da Nang.",
                )}
          </Text>
        </>
      )}
    </View>
  );
}

const layout = StyleSheet.create({
  pageIntro: { gap: space.sm },
  title: { fontSize: 44, lineHeight: 52, letterSpacing: -1.4 },
  compactTitle: { fontSize: 32, lineHeight: 39, letterSpacing: -0.7 },
  introText: { fontSize: 15, lineHeight: 23, maxWidth: 620 },
  workbench: { padding: 0, gap: 0 },
  wideWorkbench: { flexDirection: "row", alignItems: "stretch" },
  main: { flex: 1, minWidth: 0 },
  steps: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    paddingHorizontal: space.lg,
  },
  compactSteps: { paddingHorizontal: space.sm },
  step: {
    minWidth: 0,
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: space.lg,
    paddingHorizontal: space.xs,
    gap: space.sm,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  compactStep: { gap: space.xs, paddingHorizontal: 0 },
  stepNumber: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  numberText: { fontFamily: font.mono, fontSize: 12, fontWeight: "600" },
  stepLabel: { lineHeight: 17, textAlign: "center" },
  stage: { gap: space.lg, padding: space.lg },
  compactStage: { gap: space.md, padding: space.md },
  desktopStage: { padding: space.xxl, gap: space.xl },
  sectionIntro: { gap: space.sm },
  stageTitle: { fontSize: 24, lineHeight: 32, letterSpacing: -0.45 },
  sectionDescription: { fontSize: 14, lineHeight: 22, maxWidth: 570 },
  storyEditor: { gap: space.xs },
  input: { minHeight: 48 },
  storyInput: { minHeight: 156, fontSize: 16, lineHeight: 25 },
  compactStoryInput: { minHeight: 128 },
  desktopStoryInput: { minHeight: 188 },
  editorTools: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 48,
    gap: space.sm,
  },
  count: { marginLeft: "auto", fontFamily: font.mono, flexShrink: 0 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  privacy: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    borderTopWidth: 1,
    paddingTop: space.lg,
  },
  textAction: {
    minHeight: 48,
    minWidth: 48,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.sm,
    borderRadius: radius.sm,
  },
  stopFields: { gap: space.md },
  stopField: { flexDirection: "row", alignItems: "flex-end", gap: space.md },
  stopMarker: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 7,
  },
  indent: { marginLeft: 40 },
  fieldBody: { flex: 1, minWidth: 0 },
  timeSection: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    paddingVertical: space.xs,
    gap: space.xs,
  },
  timeFields: { gap: space.md },
  timePreview: { paddingHorizontal: space.sm, paddingBottom: space.sm },
  hourRow: { flexDirection: "row" },
  resultGroups: { gap: space.lg },
  resultGroup: { borderTopWidth: 1, paddingTop: space.md, gap: space.md },
  groupHeading: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: space.sm,
  },
  rail: {
    width: 294,
    borderLeftWidth: 1,
    borderTopRightRadius: radius.card,
    borderBottomRightRadius: radius.card,
    padding: space.xl,
    gap: space.lg,
  },
  railCity: { flexDirection: "row", alignItems: "center", gap: space.xs },
  railTitle: { fontSize: 20, lineHeight: 28 },
  railItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: space.md,
    gap: space.sm,
    borderWidth: 1,
    borderRadius: radius.control,
  },
  railItemName: { fontSize: 15 },
  railStop: {
    minHeight: 58,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.md,
  },
  railStopName: { paddingTop: space.xs },
  railConnector: {
    position: "absolute",
    top: 24,
    left: 13,
    bottom: -4,
    width: 2,
  },
  diagram: { height: 132, borderRadius: radius.control, overflow: "hidden" },
});
