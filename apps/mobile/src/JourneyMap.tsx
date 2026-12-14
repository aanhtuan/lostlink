import { Text } from "react-native";
import type { MapProps } from "./journeyGeo";
import { useI18n, useStyles } from "./ui";

export function JourneyMap(_props: MapProps) {
  const { tr } = useI18n();
  const s = useStyles();
  return (
    <Text style={s.muted}>
      {tr(
        "Bản đồ tương tác hiện có trên LostLink web.",
        "The interactive map is currently available on LostLink web.",
      )}
    </Text>
  );
}
