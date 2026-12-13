import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  Pressable,
  Text,
  type PressableProps,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { useTheme } from "./theme";

/** Exponential ease-out curve (minimalist-ui & animate specification: cubic-bezier(0.16, 1, 0.3, 1)). */
export const EASE_OUT_EXPO = Easing.bezier(0.16, 1, 0.3, 1);
export const EASE_OUT_QUART = Easing.bezier(0.25, 1, 0.5, 1);

/** Detects OS / browser prefers-reduced-motion setting. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (Platform.OS === "web" && typeof window !== "undefined") {
      return (
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
      );
    }
    return false;
  });

  useEffect(() => {
    if (Platform.OS === "web" && typeof window !== "undefined") {
      const mql = window.matchMedia?.("(prefers-reduced-motion: reduce)");
      if (!mql) return;
      const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
      mql.addEventListener?.("change", onChange);
      return () => mql.removeEventListener?.("change", onChange);
    }
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((val) => {
        if (mounted) setReduced(val);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (val) => setReduced(val),
    );
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  return reduced;
}

/**
 * Refined editorial entrance: translateY(12px) + subtle scale(0.988 → 1) + opacity
 * resolving smoothly with exponential ease-out cubic-bezier(0.16, 1, 0.3, 1).
 */
export function FadeInView({
  children,
  delay = 0,
  duration = 460,
  distance = 12,
  style,
}: {
  children: ReactNode;
  delay?: number;
  duration?: number;
  distance?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(reduced ? 1 : 0));

  useEffect(() => {
    if (reduced) {
      progress.setValue(1);
      return;
    }
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration,
      delay: Math.min(delay, 420),
      easing: EASE_OUT_EXPO,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [delay, duration, progress, reduced]);

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [distance, 0],
  });
  const scale = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.988, 1],
  });

  return (
    <Animated.View
      style={[
        style,
        reduced
          ? undefined
          : {
              opacity: progress,
              transform: [{ translateY }, { scale }],
            },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/**
 * Crisp micro-scale button interaction (scale(0.975) on press, 110ms down / 180ms up).
 */
export function ScalePressable({
  children,
  scaleTo = 0.975,
  disabled,
  onPressIn,
  onPressOut,
  containerStyle,
  style,
  ...props
}: PressableProps & {
  scaleTo?: number;
  containerStyle?: StyleProp<ViewStyle>;
  style?: PressableProps["style"];
}) {
  const reduced = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (reduced || disabled) scale.setValue(1);
    return () => scale.stopAnimation();
  }, [disabled, reduced, scale]);

  function animateTo(toValue: number, duration: number) {
    if (reduced || disabled) return;
    Animated.timing(scale, {
      toValue,
      duration,
      easing: EASE_OUT_QUART,
      useNativeDriver: true,
    }).start();
  }

  return (
    <Animated.View style={[containerStyle, { transform: [{ scale }] }]}>
      <Pressable
        {...props}
        disabled={disabled}
        onPressIn={(e) => {
          animateTo(scaleTo, 110);
          onPressIn?.(e);
        }}
        onPressOut={(e) => {
          animateTo(1, 180);
          onPressOut?.(e);
        }}
        style={style}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

/**
 * Smooth exponential ease-out numeric counter for bento metric tiles.
 * Instantly shows target value when prefers-reduced-motion is enabled.
 */
export function CountUpNumber({
  value,
  duration = 460,
  style,
}: {
  value: number;
  duration?: number;
  style?: StyleProp<TextStyle>;
}) {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(reduced ? value : 0);
  const prevRef = useRef(reduced ? value : 0);

  useEffect(() => {
    const startVal = prevRef.current;
    const diff = value - startVal;
    if (diff === 0) return;

    let frame = 0;
    const start = Date.now();
    const step = () => {
      const elapsed = Date.now() - start;
      const t = reduced || duration <= 0 ? 1 : Math.min(1, elapsed / duration);
      // Exponential ease-out: 1 - 2^(-10t)
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      const next = Math.round(startVal + diff * eased);
      prevRef.current = next;
      setDisplay(next);
      if (t < 1) {
        frame = requestAnimationFrame(step);
      }
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, duration, reduced]);

  return <Text style={style}>{reduced ? value : display}</Text>;
}

/**
 * Calm pulsing status indicator dot for active community & unread states.
 */
export function PulseDot({
  color,
  size = 6,
}: {
  color: string;
  size?: number;
}) {
  const reduced = useReducedMotion();
  const [pulse] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (reduced) {
      pulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.42,
          duration: 1100,
          easing: EASE_OUT_QUART,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1100,
          easing: EASE_OUT_QUART,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, reduced]);

  return (
    <Animated.View
      style={{
        width: size,
        height: size,
        borderRadius: 2,
        backgroundColor: color,
        opacity: pulse,
      }}
    />
  );
}

/**
 * Calm pulsing skeleton block for loading states.
 */
export function SkeletonBox({ style }: { style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const [opacity] = useState(() => new Animated.Value(0.6));

  useEffect(() => {
    if (reduced) {
      opacity.setValue(0.75);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.95,
          duration: 800,
          easing: EASE_OUT_QUART,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.45,
          duration: 800,
          easing: EASE_OUT_QUART,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity, reduced]);

  return (
    <Animated.View
      style={[{ backgroundColor: colors.surface, opacity }, style]}
    />
  );
}
