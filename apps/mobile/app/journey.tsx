import { useState } from "react";
import { Text, View } from "react-native";
import { api, rpc, type Report } from "../src/client";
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

function localDay() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10);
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
  const action = useAction();
  const [story, setStory] = useState("");
  const [item, setItem] = useState("");
  const [places, setPlaces] = useState([""]);
  const [day, setDay] = useState("");
  const [from, setFrom] = useState("");
  const [until, setUntil] = useState("");
  const [estimated, setEstimated] = useState<{ from: string; until: string }>();
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState("");
  const [groups, setGroups] = useState<Group[] | null>(null);

  async function interpret() {
    setReady(true);
    setGroups(null);
    setNotice("");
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
    if ((start || end) && !date)
      throw new Error(
        tr("Thêm ngày để lọc theo giờ.", "Enter a date to filter by time."),
      );
    const validClock = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (
      (start && !validClock.test(start)) ||
      (end && !validClock.test(end)) ||
      (start && end && start >= end)
    )
      throw new Error(
        tr(
          "Nhập khoảng giờ hợp lệ, ví dụ 08:00 đến 13:00.",
          "Enter a valid time window, e.g. 08:00 to 13:00.",
        ),
      );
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
      )
        throw new Error(
          tr(
            "Nhập ngày theo dạng NĂM-THÁNG-NGÀY.",
            "Enter a valid date in YYYY-MM-DD format.",
          ),
        );
      lower = new Date(`${date}T${start || "00:00"}:00`).toISOString();
      if (end) upper = new Date(`${date}T${end}:00`).toISOString();
      else {
        base.setDate(base.getDate() + 1);
        upper = base.toISOString();
      }
    }
    const distinct = [
      ...new Map(
        places
          .map((p) => p.trim())
          .filter(Boolean)
          .map((p) => [p.toLowerCase(), p]),
      ).values(),
    ];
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
  }

  return (
    <Page
      title={tr("Tìm theo hành trình", "Search by journey")}
      narrow
      subtitle={tr(
        "Tìm tin nhặt được ở các điểm bạn đã ghé tại Đà Nẵng.",
        "Look for found items at the places you visited in Da Nang.",
      )}
    >
      <Card>
        <Field
          label={tr("Bạn đã đi đâu?", "Where did you go?")}
          value={story}
          multiline
          editable={!action.busy}
          maxLength={1200}
          onChangeText={setStory}
          placeholder={tr(
            "Hôm qua sáng mình ghé quán ở Duy Tân rồi tới trường. Đến trưa mới biết mất tai nghe.",
            "Yesterday I stopped at a café and went to school. Around noon I noticed my earbuds were missing.",
          )}
          hint={tr(
            "Lời kể không được đăng thành tin. Tránh nhập số điện thoại, mã thẻ hoặc địa chỉ nhà.",
            "Your story is not posted. Leave out phone numbers, ID numbers and home addresses.",
          )}
        />
        <View style={s.row}>
          <Button
            title={tr("Tách lời kể", "Extract suggestions")}
            disabled={!story.trim() || action.busy}
            onPress={() => action.run(interpret)}
          />
          {!ready && (
            <Button
              secondary
              title={tr("Điền thủ công", "Enter manually")}
              onPress={() => setReady(true)}
            />
          )}
        </View>
        {!!notice && (
          <Text accessibilityLiveRegion="polite" style={s.muted}>
            {notice}
          </Text>
        )}
        <ErrorText error={action.error} />
      </Card>
      {ready && (
        <Card>
          <Field
            label={tr("Đồ bị mất", "Lost item")}
            value={item}
            maxLength={100}
            editable={!action.busy}
            onChangeText={setItem}
          />
          {places.map((place, index) => (
            <Field
              key={index}
              label={tr(`Điểm đã ghé ${index + 1}`, `Stop ${index + 1}`)}
              value={place}
              maxLength={100}
              editable={!action.busy}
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
          ))}
          {places.length < 3 && (
            <Button
              secondary
              title={tr("Thêm điểm đã ghé", "Add a stop")}
              disabled={action.busy}
              onPress={() => setPlaces((current) => [...current, ""])}
            />
          )}
          {estimated && (
            <Text style={s.muted}>
              {tr(
                `Giờ gợi ý: ${estimated.from}–${estimated.until || "cuối ngày"}. Thêm ngày nếu muốn dùng khoảng giờ này.`,
                `Suggested window: ${estimated.from}–${estimated.until || "end of day"}. Add a date to use it.`,
              )}
            </Text>
          )}
          <Field
            label={tr("Ngày (không bắt buộc)", "Date (optional)")}
            placeholder="YYYY-MM-DD"
            maxLength={10}
            value={day}
            editable={!action.busy}
            onChangeText={setDay}
          />
          <Field
            label={tr("Từ giờ (không bắt buộc)", "From (optional)")}
            placeholder="HH:MM"
            maxLength={5}
            value={from}
            editable={!action.busy}
            onChangeText={setFrom}
          />
          <Field
            label={tr("Đến giờ (không bắt buộc)", "Until (optional)")}
            placeholder="HH:MM"
            maxLength={5}
            value={until}
            editable={!action.busy}
            onChangeText={setUntil}
          />
          {estimated && day.trim() && (
            <Button
              secondary
              title={tr("Dùng giờ gợi ý", "Use suggested hours")}
              disabled={action.busy}
              onPress={() => {
                setFrom(estimated.from);
                setUntil(estimated.until);
              }}
            />
          )}
          <Text style={s.muted}>
            {tr(
              "Bỏ trống những gì bạn không nhớ. Nếu có ngày, kết quả chỉ gồm tin trong khoảng bạn chọn.",
              "Leave unknown details blank. A date restricts results to the selected window.",
            )}
          </Text>
          <Button
            title={tr("Tìm đồ nhặt được", "Find matching reports")}
            loading={action.busy}
            onPress={() => action.run(search)}
          />
        </Card>
      )}
      {groups?.map(({ area, reports }) => (
        <Card key={area}>
          <Text accessibilityRole="header" style={s.label}>
            {area || tr("Toàn Đà Nẵng", "All of Da Nang")}
          </Text>
          {reports.length ? (
            <ReportList reports={reports} columns={1} />
          ) : (
            <Text style={s.muted}>
              {tr(
                "Chưa thấy tin phù hợp tại Đà Nẵng. Thử sửa tên đồ vật hoặc điểm đã ghé.",
                "No matches in Da Nang. Try adjusting the item or stop.",
              )}
            </Text>
          )}
        </Card>
      ))}
    </Page>
  );
}
