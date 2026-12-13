import { StyleSheet, Text, View } from "react-native";
import { Icon } from "./icons";
import { useTheme } from "./theme";

export function NotificationBell({
  count,
  size,
  color,
}: {
  count: number;
  size: number;
  color: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.icon}
    >
      <Icon name="bell" size={size} color={color} />
      {count > 0 && (
        <View
          testID="notification-unread-badge"
          pointerEvents="none"
          style={[
            styles.badge,
            {
              start: size - (count > 99 ? 9 : 6),
              backgroundColor: colors.emerald,
              borderColor: colors.card,
            },
          ]}
        >
          <Text
            allowFontScaling={false}
            style={[styles.count, { color: colors.card }]}
          >
            {count > 99 ? "99+" : count}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  icon: { position: "relative" },
  badge: {
    position: "absolute",
    top: -6,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 3,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  count: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: "800",
    includeFontPadding: false,
  },
});
