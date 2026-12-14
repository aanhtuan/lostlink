import { useState } from "react";
import { Linking, Text, View } from "react-native";
import { JourneyMap } from "./JourneyMap";
import { isJourneyPoint, type MapPoint } from "./journeyGeo";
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
  const [open, setOpen] = useState(false);
  const [coordinates, setCoordinates] = useState("");
  function pick(point: MapPoint) {
    if (disabled) return;
    if (!isJourneyPoint(point)) {
      a.setError(
        tr("Chọn một vị trí tại Đà Nẵng.", "Choose a location in Da Nang."),
      );
      return;
    }
    a.setError("");
    onChange(point);
  }
  return (
    <View style={{ gap: 8 }}>
      <Text style={s.label}>
        {tr("Vị trí nhặt được (không bắt buộc)", "Found location (optional)")}
      </Text>
      <Text style={s.muted}>
        {tr(
          "Ghim ở nơi công cộng bạn nhặt được đồ. LostLink dùng ghim để tìm dọc tuyến và chỉ hiện tên khu vực trong tin.",
          "Pin the public spot where you found the item. LostLink uses the pin for route search and shows only the area in the report.",
        )}
      </Text>
      {pin && (
        <Text accessibilityLiveRegion="polite" style={s.label}>
          {tr("Đã đặt ghim", "Location pinned")}
        </Text>
      )}
      <View style={s.row}>
        <Button
          secondary
          icon="pin"
          minHeight={48}
          disabled={disabled}
          title={
            open
              ? tr("Đóng bản đồ", "Close map")
              : pin
                ? tr("Sửa ghim", "Edit pin")
                : tr("Ghim vị trí", "Pin location")
          }
          onPress={() => {
            a.setError("");
            setOpen(!open);
          }}
        />
        {pin && (
          <Button
            secondary
            minHeight={48}
            disabled={disabled}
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
            pin={pin}
            onPick={pick}
          />
          <Field
            label={tr("Tọa độ vị trí", "Location coordinates")}
            hint={tr(
              "Hoặc dán vĩ độ, kinh độ, ví dụ 16.0544, 108.2022.",
              "Or paste latitude, longitude, for example 16.0544, 108.2022.",
            )}
            maxLength={55}
            editable={!disabled}
            value={coordinates}
            onChangeText={setCoordinates}
          />
          <View style={s.row}>
            <Button
              secondary
              minHeight={48}
              disabled={disabled || !coordinates.trim()}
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
              disabled={disabled}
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
