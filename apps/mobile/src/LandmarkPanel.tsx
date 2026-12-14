import { useEffect, useRef, type ComponentRef } from "react";
import { Platform, Text, View } from "react-native";
import { JourneyMap } from "./JourneyMap";
import {
  searchDistanceLabel,
  type Landmark,
  type LandmarkRadius,
} from "./journeyPlaces";
import { space } from "./theme";
import { Button, ErrorText, useI18n, useStyles } from "./ui";

type Props = {
  stops: string[];
  activeStop: string;
  landmark?: Landmark;
  radius: LandmarkRadius;
  busy: boolean;
  locating: boolean;
  searching: boolean;
  locateError: string;
  searchError: string;
  onChoose: (stop: string) => void;
  onLocate: () => void;
  onSearch: (landmark: Landmark) => void;
};

export function LandmarkPanel({
  stops,
  activeStop,
  landmark,
  radius,
  busy,
  locating,
  searching,
  locateError,
  searchError,
  onChoose,
  onLocate,
  onSearch,
}: Props) {
  const s = useStyles();
  const { tr } = useI18n();
  const landmarkTitle = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (landmark && Platform.OS === "web") landmarkTitle.current?.focus();
  }, [landmark]);
  return (
    <View style={{ gap: space.md }} testID="landmark-panel">
      <View style={{ gap: space.xs }}>
        <Text accessibilityRole="header" aria-level={3} style={s.label}>
          {tr("Quét quanh mốc", "Search near a landmark")}
        </Text>
        <Text style={s.muted}>
          {tr(
            "Chỉ cần một mốc. Tìm cả tin gần đó dù người nhặt ghi tên đường khác.",
            "One landmark is enough to find nearby reports, even if they name a different street.",
          )}
        </Text>
      </View>
      {stops.length > 1 && (
        <View style={{ gap: space.xs }}>
          <Text accessibilityLiveRegion="polite" style={s.muted}>
            {tr(`Mốc đã chọn: ${activeStop}`, `Selected stop: ${activeStop}`)}
          </Text>
          <View style={s.row}>
            {stops.map((stop, index) => (
              <Button
                key={stop}
                minHeight={48}
                secondary={activeStop !== stop}
                disabled={busy || activeStop === stop}
                title={tr(`Chọn mốc ${index + 1}`, `Choose stop ${index + 1}`)}
                onPress={() => onChoose(stop)}
              />
            ))}
          </View>
        </View>
      )}
      {!landmark ? (
        <View style={s.row}>
          <Button
            icon="pin"
            minHeight={48}
            title={tr("Xác định mốc", "Locate landmark")}
            loading={locating}
            disabled={activeStop.length < 2 || busy}
            onPress={onLocate}
          />
        </View>
      ) : (
        <>
          <View style={{ gap: space.xs }}>
            <View
              ref={landmarkTitle}
              accessibilityRole="header"
              aria-level={4}
              tabIndex={-1}
            >
              <Text style={s.label}>
                {tr(
                  `Mốc tìm kiếm: ${landmark.label}`,
                  `Search landmark: ${landmark.label}`,
                )}
              </Text>
            </View>
            <Text style={s.muted}>
              {tr(
                "Kiểm tra tên mốc. Nếu sai, nhập tên cụ thể hơn hoặc dán tọa độ vào ô điểm đã ghé.",
                "Check the landmark. To correct it, enter a more specific name or paste coordinates into the stop field.",
              )}
            </Text>
          </View>
          {Platform.OS === "web" && (
            <JourneyMap
              label={tr("Bản đồ phạm vi quanh mốc", "Landmark search area map")}
              pin={landmark.point}
              searchRadius={radius}
            />
          )}
          <View style={s.row}>
            <Button
              icon="search"
              minHeight={48}
              title={tr(
                `Quét trong ${searchDistanceLabel(radius)}`,
                `Search within ${searchDistanceLabel(radius)}`,
              )}
              loading={searching}
              disabled={busy}
              onPress={() => onSearch(landmark)}
            />
          </View>
        </>
      )}
      <ErrorText error={locateError || searchError} />
    </View>
  );
}
