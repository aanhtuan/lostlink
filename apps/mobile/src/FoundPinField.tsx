import { useState } from "react";
import { Linking, Text, View } from "react-native";
import { JourneyMap } from "./JourneyMap";
import { isJourneyPoint, type MapPoint } from "./journeyGeo";
import { resolveLandmark, type Landmark } from "./journeyPlaces";
import { space } from "./theme";
import { Button, ErrorText, Field, useAction, useI18n, useStyles } from "./ui";

export function FoundPinField({
  pin,
  onChange,
  disabled,
}: {
  pin: MapPoint | null;
  onChange: (point: MapPoint | null) => void;
  disabled: boolean;
}) {
  const { tr } = useI18n();
  const s = useStyles();
  const a = useAction();
  const locate = useAction();
  const locked = disabled || locate.busy;
  const [open, setOpen] = useState(false);
  const [coordinates, setCoordinates] = useState("");
  const [place, setPlace] = useState("");
  const [suggestion, setSuggestion] = useState<Landmark>();
  function pick(point: MapPoint) {
    if (locked) return;
    if (!isJourneyPoint(point)) {
      a.setError(
        tr("Chọn một vị trí tại Đà Nẵng.", "Choose a location in Da Nang."),
      );
      return;
    }
    a.setError("");
    setSuggestion(undefined);
    onChange(point);
  }
  return (
    <View style={{ gap: space.sm }}>
      <Text style={s.label}>
        {tr("Vị trí nhặt được (không bắt buộc)", "Found location (optional)")}
      </Text>
      <Text style={s.muted}>
        {tr(
          "Thêm ghim để người mất tìm thấy tin khi họ tìm gần đây, kể cả khi ghi khác tên đường. Tin công khai chỉ hiện tên khu vực.",
          "Add a pin so someone searching nearby can find your report even if they enter a different street. The public report shows only the area.",
        )}
      </Text>
      {pin && (
        <Text accessibilityLiveRegion="polite" style={s.label}>
          {tr("Đã đặt ghim", "Location pinned")}
        </Text>
      )}
      <View style={s.row}>
        <Button
          secondary={Boolean(pin) || open}
          icon="pin"
          minHeight={48}
          disabled={locked}
          title={
            open
              ? tr("Đóng bản đồ", "Close map")
              : pin
                ? tr("Sửa ghim", "Edit pin")
                : tr("Ghim vị trí", "Pin location")
          }
          onPress={() => {
            a.setError("");
            locate.setError("");
            setSuggestion(undefined);
            setOpen(!open);
          }}
        />
        {pin && (
          <Button
            secondary
            minHeight={48}
            disabled={locked}
            title={tr("Bỏ ghim", "Remove pin")}
            onPress={() => {
              a.setError("");
              setCoordinates("");
              onChange(null);
            }}
          />
        )}
      </View>
      {open && (
        <>
          <JourneyMap
            label={tr("Bản đồ vị trí nhặt được", "Found location map")}
            pin={suggestion?.point ?? pin}
            onPick={pick}
          />
          <Field
            label={tr("Tên địa điểm công cộng", "Public place name")}
            hint={tr(
              "Chỉ dùng tên địa điểm nếu bạn nhặt được ở ngay mốc đó. Nếu nhặt ở đoạn đường bên cạnh, đặt ghim đúng chỗ trên bản đồ hoặc dán tọa độ.",
              "Use a place name only if you found it right there. If it was on a nearby street, pin the actual spot on the map or paste its coordinates.",
            )}
            value={place}
            maxLength={100}
            editable={!locked}
            onChangeText={(value) => {
              setPlace(value);
              setSuggestion(undefined);
              locate.setError("");
            }}
          />
          <View style={s.row}>
            <Button
              secondary
              minHeight={48}
              disabled={locked || place.trim().length < 2}
              loading={locate.busy}
              title={tr("Tìm địa điểm", "Find place")}
              onPress={() =>
                locate.run(async () => {
                  setSuggestion(undefined);
                  setSuggestion(await resolveLandmark(place));
                })
              }
            />
            {suggestion && (
              <Button
                minHeight={48}
                disabled={locked}
                title={tr("Dùng địa điểm này", "Use this place")}
                onPress={() => pick(suggestion.point)}
              />
            )}
          </View>
          {suggestion && (
            <Text accessibilityLiveRegion="polite" style={s.label}>
              {tr(
                `Gợi ý: ${suggestion.label}`,
                `Suggested place: ${suggestion.label}`,
              )}
            </Text>
          )}
          <ErrorText error={locate.error} />
          <Field
            label={tr("Tọa độ vị trí", "Location coordinates")}
            hint={tr(
              "Hoặc dán vĩ độ, kinh độ, ví dụ 16.0544, 108.2022.",
              "Or paste latitude, longitude, for example 16.0544, 108.2022.",
            )}
            maxLength={55}
            editable={!locked}
            value={coordinates}
            onChangeText={setCoordinates}
          />
          <View style={s.row}>
            <Button
              secondary
              minHeight={48}
              disabled={locked || !coordinates.trim()}
              title={tr("Dùng tọa độ", "Use coordinates")}
              onPress={() => {
                const parsed =
                  /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(
                    coordinates,
                  );
                if (!parsed) {
                  a.setError(
                    tr(
                      "Nhập theo dạng vĩ độ, kinh độ.",
                      "Enter latitude, longitude.",
                    ),
                  );
                  return;
                }
                pick({ lat: Number(parsed[1]), lng: Number(parsed[2]) });
              }}
            />
            <Button
              secondary
              minHeight={48}
              disabled={locked}
              title={tr("Mở Google Maps", "Open Google Maps")}
              onPress={() =>
                a.run(() =>
                  Linking.openURL(
                    "https://www.google.com/maps/search/?api=1&query=Da+Nang",
                  ),
                )
              }
            />
          </View>
          <ErrorText error={a.error} />
        </>
      )}
    </View>
  );
}
