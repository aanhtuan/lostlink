import { View } from "react-native";
import Svg, {
  Circle,
  Line,
  Path,
  Polyline,
  Rect,
} from "react-native-svg";
import { useTheme } from "./theme";

export type IconName =
  | "alertTriangle"
  | "arrowLeft"
  | "arrowRight"
  | "arrowUpRight"
  | "bell"
  | "calendar"
  | "camera"
  | "check"
  | "checkCircle"
  | "chevronRight"
  | "clock"
  | "contact"
  | "documents"
  | "handshake"
  | "image"
  | "keys"
  | "link"
  | "monitor"
  | "moon"
  | "pin"
  | "package"
  | "pets"
  | "plus"
  | "refresh"
  | "search"
  | "send"
  | "shield"
  | "filters"
  | "electronics"
  | "sparkles"
  | "sun"
  | "user"
  | "bags"
  | "close";

function renderGlyph(name: IconName, color: string, sw: number) {
  const common = {
    stroke: color,
    strokeWidth: sw,
    strokeLinecap: "square" as const,
    strokeLinejoin: "miter" as const,
    fill: "none",
  };

  switch (name) {
    case "arrowLeft":
      return (
        <>
          <Line x1="19" y1="12" x2="5" y2="12" {...common} />
          <Polyline points="11 18 5 12 11 6" {...common} />
        </>
      );
    case "arrowRight":
      return (
        <>
          <Line x1="5" y1="12" x2="19" y2="12" {...common} />
          <Polyline points="13 6 19 12 13 18" {...common} />
        </>
      );
    case "arrowUpRight":
      return (
        <>
          <Line x1="7" y1="17" x2="17" y2="7" {...common} />
          <Polyline points="8 7 17 7 17 16" {...common} />
        </>
      );
    case "chevronRight":
      return <Polyline points="9 6 15 12 9 18" {...common} />;
    case "plus":
      return (
        <>
          <Line x1="12" y1="5" x2="12" y2="19" {...common} />
          <Line x1="5" y1="12" x2="19" y2="12" {...common} />
        </>
      );
    case "close":
      return (
        <>
          <Line x1="18" y1="6" x2="6" y2="18" {...common} />
          <Line x1="6" y1="6" x2="18" y2="18" {...common} />
        </>
      );
    case "check":
      return <Polyline points="20 6 9 17 4 12" {...common} />;
    case "checkCircle":
      return (
        <>
          <Rect x="3.5" y="3.5" width="17" height="17" rx="3" {...common} />
          <Polyline points="16.5 9 10.5 15 7.5 12" {...common} />
        </>
      );
    case "search":
      return (
        <>
          <Circle cx="10.5" cy="10.5" r="6.5" {...common} />
          <Line x1="15.5" y1="15.5" x2="20" y2="20" {...common} />
        </>
      );
    case "bell":
      return (
        <>
          <Path
            d="M6 16V10a6 6 0 0 1 12 0v6l2 2H4l2-2Z"
            {...common}
          />
          <Line x1="10" y1="21" x2="14" y2="21" {...common} />
        </>
      );
    case "sun":
      return (
        <>
          <Circle cx="12" cy="12" r="4" {...common} />
          <Line x1="12" y1="3" x2="12" y2="5" {...common} />
          <Line x1="12" y1="19" x2="12" y2="21" {...common} />
          <Line x1="3" y1="12" x2="5" y2="12" {...common} />
          <Line x1="19" y1="12" x2="21" y2="12" {...common} />
          <Line x1="5.6" y1="5.6" x2="7" y2="7" {...common} />
          <Line x1="17" y1="17" x2="18.4" y2="18.4" {...common} />
          <Line x1="18.4" y1="5.6" x2="17" y2="7" {...common} />
          <Line x1="7" y1="17" x2="5.6" y2="18.4" {...common} />
        </>
      );
    case "moon":
      return (
        <Path
          d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10Z"
          {...common}
        />
      );
    case "monitor":
      return (
        <>
          <Rect x="3" y="4" width="18" height="12" rx="2" {...common} />
          <Line x1="8" y1="20" x2="16" y2="20" {...common} />
          <Line x1="12" y1="16" x2="12" y2="20" {...common} />
        </>
      );
    case "user":
      return (
        <>
          <Circle cx="12" cy="8" r="3.8" {...common} />
          <Path d="M5 20v-1.5A4.5 4.5 0 0 1 9.5 14h5a4.5 4.5 0 0 1 4.5 4.5V20" {...common} />
        </>
      );
    case "pin":
      return (
        <>
          <Path
            d="M12 21s-6-5.4-6-10.5a6 6 0 1 1 12 0C18 15.6 12 21 12 21Z"
            {...common}
          />
          <Circle cx="12" cy="10.5" r="2" {...common} />
        </>
      );
    case "clock":
      return (
        <>
          <Rect x="3.5" y="3.5" width="17" height="17" rx="3" {...common} />
          <Polyline points="12 7.5 12 12 15.5 14" {...common} />
        </>
      );
    case "calendar":
      return (
        <>
          <Rect x="3.5" y="5" width="17" height="15.5" rx="2" {...common} />
          <Line x1="8" y1="3" x2="8" y2="6.5" {...common} />
          <Line x1="16" y1="3" x2="16" y2="6.5" {...common} />
          <Line x1="3.5" y1="9.5" x2="20.5" y2="9.5" {...common} />
        </>
      );
    case "contact":
      return (
        <>
          <Rect x="3.5" y="5" width="17" height="14" rx="2" {...common} />
          <Circle cx="9" cy="10" r="1.6" {...common} />
          <Path d="M6.5 15a2.5 2.5 0 0 1 5 0M15 10h2.5M15 14h2.5" {...common} />
        </>
      );
    case "camera":
      return (
        <>
          <Path d="M4 7.5h3l1.5-2h7l1.5 2h3v11H4v-11Z" {...common} />
          <Circle cx="12" cy="13" r="3.2" {...common} />
        </>
      );
    case "image":
      return (
        <>
          <Rect x="3.5" y="4.5" width="17" height="15" rx="2" {...common} />
          <Circle cx="8.5" cy="9.5" r="1.5" {...common} />
          <Polyline points="20.5 15.5 15.5 11 7 19.5" {...common} />
        </>
      );
    case "documents":
      return (
        <>
          <Rect x="5" y="3.5" width="14" height="17" rx="2" {...common} />
          <Line x1="8.5" y1="8.5" x2="15.5" y2="8.5" {...common} />
          <Line x1="8.5" y1="12.5" x2="15.5" y2="12.5" {...common} />
          <Line x1="8.5" y1="16.5" x2="12.5" y2="16.5" {...common} />
        </>
      );
    case "electronics":
      return (
        <>
          <Rect x="6.5" y="3" width="11" height="18" rx="2" {...common} />
          <Line x1="10.5" y1="17.5" x2="13.5" y2="17.5" {...common} />
        </>
      );
    case "keys":
      return (
        <>
          <Circle cx="8" cy="12" r="4" {...common} />
          <Line x1="12" y1="12" x2="21" y2="12" {...common} />
          <Line x1="17.5" y1="12" x2="17.5" y2="15.5" {...common} />
          <Line x1="20.5" y1="12" x2="20.5" y2="16.5" {...common} />
        </>
      );
    case "bags":
      return (
        <>
          <Rect x="3.5" y="6.5" width="17" height="13" rx="2" {...common} />
          <Path d="M16 13h4.5" {...common} />
          <Path d="M8 6.5V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v1.5" {...common} />
        </>
      );
    case "pets":
      return (
        <>
          <Circle cx="7" cy="9" r="1.6" {...common} />
          <Circle cx="12" cy="7" r="1.6" {...common} />
          <Circle cx="17" cy="9" r="1.6" {...common} />
          <Path
            d="M8 17.5c0-2.5 1.8-4.5 4-4.5s4 2 4 4.5c0 1.4-1.2 2-4 2s-4-.6-4-2Z"
            {...common}
          />
        </>
      );
    case "package":
      return (
        <>
          <Path d="M12 3 4 7v10l8 4 8-4V7l-8-4Z" {...common} />
          <Polyline points="4 7 12 11 20 7" {...common} />
          <Line x1="12" y1="11" x2="12" y2="21" {...common} />
        </>
      );
    case "handshake":
      return (
        <>
          <Rect x="3.5" y="5" width="17" height="13" rx="2" {...common} />
          <Polyline points="8 11.5 11 14.5 16.5 9" {...common} />
        </>
      );
    case "link":
      return (
        <>
          <Path d="M10 14a4 4 0 0 1 0-5.6l2-2a4 4 0 0 1 5.6 5.6l-1 1" {...common} />
          <Path d="M14 10a4 4 0 0 1 0 5.6l-2 2a4 4 0 0 1-5.6-5.6l1-1" {...common} />
        </>
      );
    case "refresh":
      return (
        <>
          <Path d="M20 11A8 8 0 0 0 5.5 6.5L4 8" {...common} />
          <Polyline points="4 4 4 8 8 8" {...common} />
          <Path d="M4 13a8 8 0 0 0 14.5 4.5L20 16" {...common} />
          <Polyline points="20 20 20 16 16 16" {...common} />
        </>
      );
    case "send":
      return (
        <>
          <Path d="M20 4 3.5 10.5l6.5 3 3 6.5L20 4Z" {...common} />
          <Line x1="10" y1="13.5" x2="20" y2="4" {...common} />
        </>
      );
    case "shield":
      return (
        <>
          <Path d="M12 3 5 6v5.5C5 16.2 8 19.8 12 21c4-1.2 7-4.8 7-9.5V6l-7-3Z" {...common} />
          <Polyline points="9.2 12 11.2 14 15 10" {...common} />
        </>
      );
    case "filters":
      return (
        <>
          <Line x1="4" y1="7" x2="20" y2="7" {...common} />
          <Line x1="4" y1="17" x2="20" y2="17" {...common} />
          <Rect x="8" y="5" width="3.5" height="4" fill={color} />
          <Rect x="13" y="15" width="3.5" height="4" fill={color} />
        </>
      );
    case "sparkles":
      return (
        <>
          <Path d="M12 3.5 14 9.8 20.5 12 14 14.2 12 20.5 10 14.2 3.5 12 10 9.8 12 3.5Z" {...common} />
        </>
      );
    case "alertTriangle":
      return (
        <>
          <Path d="M12 4 3 19.5h18L12 4Z" {...common} />
          <Line x1="12" y1="10" x2="12" y2="14" {...common} />
          <Line x1="12" y1="17" x2="12.01" y2="17" {...common} />
        </>
      );
  }
}

/** Custom technical thicker-stroke SVG icons; parent owns accessible name. */
export function Icon({
  name,
  size = 18,
  color,
}: {
  name: IconName;
  size?: number;
  color?: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
    >
      <Svg width={size} height={size} viewBox="0 0 24 24">
        {renderGlyph(name, color ?? colors.ink, 2.05)}
      </Svg>
    </View>
  );
}
