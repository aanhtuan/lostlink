import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type ImageStyle,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { Link } from "expo-router";
import { useSession } from "./session";
import {
  reportStatusKey,
  api,
  configured,
  rpc,
  supabase,
  type Report,
} from "./client";
import {
  darkColors,
  font,
  space,
  radius,
  breakpoints,
  useTheme,
  type ThemeColors,
} from "./theme";
import { Icon, type IconName } from "./icons";
import { FadeInView, PulseDot, ScalePressable } from "./motion";
import { useI18n } from "./i18n";
export { colors, useTheme } from "./theme";
export { useI18n } from "./i18n";

export function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    page: { flex: 1, backgroundColor: c.bg },
    container: {
      width: "100%",
      maxWidth: 1184,
      alignSelf: "center",
      padding: space.xl,
      gap: space.xl,
      flexGrow: 1,
    },
    row: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: space.sm,
    },
    card: {
      backgroundColor: c.card,
      borderRadius: radius.card,
      padding: space.xl,
      gap: space.lg,
      borderWidth: 1,
      borderColor: c.line,
    },
    title: {
      fontFamily: font.serif,
      fontSize: 32,
      lineHeight: 38,
      fontWeight: "600",
      letterSpacing: -0.7,
      color: c.ink,
      flexShrink: 1,
    },
    h2: {
      fontSize: 17.5,
      lineHeight: 24,
      fontWeight: "600",
      letterSpacing: -0.25,
      color: c.ink,
      flexShrink: 1,
    },
    text: { fontSize: 14.5, lineHeight: 23, color: c.ink, flexShrink: 1 },
    muted: { fontSize: 13, color: c.muted, lineHeight: 20, flexShrink: 1 },
    input: {
      borderWidth: 1,
      borderColor: c.line,
      backgroundColor: c.surface,
      borderRadius: radius.control,
      paddingHorizontal: 14,
      paddingVertical: 10,
      fontSize: 14.5,
      lineHeight: 21,
      color: c.ink,
      minHeight: 42,
      minWidth: 0,
    },
    button: {
      backgroundColor: c.green,
      borderRadius: radius.sm,
      paddingVertical: 9,
      paddingHorizontal: 15,
      alignItems: "center",
      justifyContent: "center",
      flexDirection: "row",
      gap: 7,
      minHeight: 38,
      minWidth: 38,
      borderWidth: 1,
      borderColor: c.green,
    },
    buttonText: {
      color: c.onPrimary,
      fontWeight: "600",
      fontSize: 13.5,
      lineHeight: 19,
      flexShrink: 1,
      textAlign: "center",
    },
    secondary: {
      backgroundColor: c.surface,
      borderColor: c.inputLine,
    },
    error: { color: c.red, fontSize: 13.5, lineHeight: 20, flexShrink: 1 },
    pill: {
      backgroundColor: c.greenSoft,
      borderRadius: radius.xs,
      paddingHorizontal: 8,
      paddingVertical: 3,
      color: c.ink,
      overflow: "hidden",
    },
    photo: {
      width: 240,
      maxWidth: "100%",
      height: 180,
      borderRadius: radius.control,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.line,
    },
    reportCard: {
      flex: 1,
      backgroundColor: c.card,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: c.line,
      padding: 16,
      gap: 12,
    },
    reportThumbnail: {
      width: "100%",
      aspectRatio: 16 / 10,
      backgroundColor: c.surface,
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      overflow: "hidden",
    },
    reportContent: {
      gap: 6,
      minWidth: 0,
      flex: 1,
    },
    label: { fontSize: 13, fontWeight: "600", lineHeight: 19, color: c.ink },
    separator: { height: 1, backgroundColor: c.line },
  });
}

/** Static fallback styles (dark charcoal palette). Prefer useStyles() inside components. */
export const styles = createStyles(darkColors);

export function useStyles() {
  const { colors: c } = useTheme();
  return useMemo(() => createStyles(c), [c]);
}

export function StatusBadge({
  label,
  tone = "primary",
  dot = false,
  pulse = false,
  uppercase = true,
}: {
  label: string;
  tone?: "primary" | "emerald" | "amber" | "red" | "neutral";
  dot?: boolean;
  pulse?: boolean;
  uppercase?: boolean;
}) {
  const { colors: c } = useTheme();
  const palette = {
    primary: { bg: c.emeraldSoft, fg: c.emerald, border: c.emeraldBorder, dot: c.emerald },
    emerald: { bg: c.emeraldSoft, fg: c.emerald, border: c.emeraldBorder, dot: c.emerald },
    amber: { bg: c.amberSoft, fg: c.amber, border: c.amberBorder, dot: c.amberDot },
    red: { bg: c.redSoft, fg: c.red, border: c.redBorder, dot: c.red },
    neutral: { bg: c.surface, fg: c.muted, border: c.line, dot: c.muted },
  }[tone];

  return (
    <View
      style={{
        backgroundColor: palette.bg,
        borderWidth: 1,
        borderColor: palette.border,
        borderRadius: 5,
        paddingHorizontal: 8,
        paddingVertical: 3,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        alignSelf: "flex-start",
      }}
    >
      {dot &&
        (pulse ? (
          <PulseDot color={palette.dot} size={5} />
        ) : (
          <View
            style={{
              width: 5,
              height: 5,
              borderRadius: 2,
              backgroundColor: palette.dot,
            }}
          />
        ))}
      <Text
        style={{
          fontSize: 10.5,
          lineHeight: 14,
          fontWeight: "700",
          letterSpacing: uppercase ? 0.55 : 0.1,
          textTransform: uppercase ? "uppercase" : "none",
          color: palette.fg,
        }}
      >
        {label}
      </Text>
    </View>
  );
}

export function Page({
  title,
  subtitle,
  children,
  narrow = false,
  wide = false,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  narrow?: boolean;
  wide?: boolean;
}) {
  const { width } = useWindowDimensions();
  const { colors: c } = useTheme();
  const { tr } = useI18n();
  const s = useStyles();
  const compact = width < breakpoints.tablet;
  return (
    <ScrollView
      style={s.page}
      contentContainerStyle={{ flexGrow: 1 }}
      keyboardShouldPersistTaps="handled"
    >
      <View
        style={[
          s.container,
          {
            padding: compact ? space.lg : space.xxl,
            paddingTop: wide
              ? compact
                ? space.lg
                : 28
              : compact
                ? space.xl
                : 36,
          },
          wide && { maxWidth: 1240, gap: space.xl },
          narrow && { maxWidth: 540 },
        ]}
      >
        {Boolean(title) && (
          <FadeInView duration={380} distance={10} style={{ gap: 6 }}>
            <Text
              accessibilityRole="header"
              aria-level={1}
              style={[s.title, compact && { fontSize: 26, lineHeight: 32 }]}
            >
              {title}
            </Text>
            {Boolean(subtitle) && <Text style={s.muted}>{subtitle}</Text>}
          </FadeInView>
        )}
        {children}
        <View
          style={{ marginTop: "auto", paddingTop: space.xxl, gap: space.sm }}
        >
          <View style={s.separator} />
          <View
            style={[
              s.row,
              { justifyContent: "space-between", paddingVertical: space.sm },
            ]}
          >
            <Text style={[s.muted, { fontFamily: font.mono, fontSize: 12 }]}>
              {tr("LostLink · Kết nối đồ thất lạc", "LostLink · Lost & Found Network")}
            </Text>
            <View style={s.row}>
              <Icon name="shield" size={14} color={c.muted} />
              <Text style={[s.muted, { fontSize: 12.5 }]}>
                {tr("Bằng chứng sở hữu luôn riêng tư", "Ownership proof stays private")}
              </Text>
            </View>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

export function Card({
  children,
  style,
  testID,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const { width } = useWindowDimensions();
  const s = useStyles();
  return (
    <View
      testID={testID}
      style={[
        s.card,
        width < breakpoints.tablet && { padding: space.lg },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Button({
  title,
  accessibilityLabel,
  expanded,
  onPress,
  secondary = false,
  destructive = false,
  disabled = false,
  icon,
  fullWidth = false,
  loading = false,
  minHeight,
}: {
  title: string;
  accessibilityLabel?: string;
  expanded?: boolean;
  onPress: () => void;
  secondary?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  icon?: IconName;
  fullWidth?: boolean;
  loading?: boolean;
  minHeight?: number;
}) {
  const { colors: c } = useTheme();
  const s = useStyles();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const blocked = disabled || loading;
  const foreground = destructive ? c.red : secondary ? c.ink : c.onPrimary;

  return (
    <ScalePressable
      scaleTo={0.98}
      containerStyle={fullWidth ? { width: "100%" } : undefined}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: blocked, busy: loading }}
      aria-expanded={expanded}
      disabled={blocked}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [
        s.button,
        secondary && s.secondary,
        destructive && { backgroundColor: c.redSoft, borderColor: c.redBorder },
        fullWidth && { width: "100%" },
        minHeight !== undefined && { minHeight },
        (hovered || pressed) &&
          !blocked && {
            backgroundColor: destructive ? c.redBorder : secondary ? c.surfaceHover : c.greenHover,
            borderColor: destructive ? c.red : secondary ? c.inputLine : c.greenHover,
          },
        focused && {
          borderColor: c.focus,
          outlineColor: c.focus,
          outlineWidth: 1.5,
          outlineOffset: 2,
        },
        blocked && { opacity: 0.42 },
      ]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={foreground}
        />
      ) : icon ? (
        <View
          style={
            hovered && !blocked
              ? {
                  transform:
                    icon === "arrowUpRight"
                      ? [{ translateX: 2 }, { translateY: -2 }]
                      : icon === "arrowRight"
                        ? [{ translateX: 3 }]
                        : icon === "arrowLeft"
                          ? [{ translateX: -3 }]
                          : [{ scale: 1.08 }],
                }
              : undefined
          }
        >
          <Icon
            name={icon}
            size={15}
            color={foreground}
          />
        </View>
      ) : null}
      <Text style={[s.buttonText, { color: foreground }]}>{title}</Text>
    </ScalePressable>
  );
}

export function Field({
  label,
  hint,
  style,
  onFocus,
  onBlur,
  ...props
}: TextInputProps & { label: string; hint?: string }) {
  const { colors: c } = useTheme();
  const s = useStyles();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6, minWidth: 0 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        {...props}
        accessibilityLabel={label}
        placeholderTextColor={c.placeholder}
        selectionColor={c.ink}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        style={[
          s.input,
          props.multiline && { minHeight: 108, textAlignVertical: "top" },
          focused && {
            backgroundColor: c.card,
            borderColor: c.focus,
          },
          props.editable === false && { backgroundColor: c.bg, opacity: 0.65 },
          style,
        ]}
      />
      {Boolean(hint) && <Text style={s.muted}>{hint}</Text>}
    </View>
  );
}

export function ErrorText({ error }: { error: string }) {
  const { colors: c } = useTheme();
  const s = useStyles();
  return error ? (
    <FadeInView duration={220} distance={4}>
      <View
        style={{
          backgroundColor: c.redSoft,
          borderWidth: 1,
          borderColor: c.redBorder,
          borderRadius: radius.control,
          padding: space.md,
          flexDirection: "row",
          alignItems: "center",
          gap: space.sm,
        }}
      >
        <Icon name="alertTriangle" size={15} color={c.red} />
        <Text accessibilityRole="alert" style={[s.error, { flex: 1 }]}>
          {error}
        </Text>
      </View>
    </FadeInView>
  ) : null;
}

export function EmptyState({
  icon = "search",
  title,
  description,
  action,
}: {
  icon?: IconName;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  const { colors: c } = useTheme();
  const s = useStyles();
  return (
    <FadeInView
      duration={340}
      distance={8}
      style={{
        paddingVertical: space.xxl,
        alignItems: "center",
        gap: space.md,
      }}
    >
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: radius.control,
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.line,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icon name={icon} size={20} color={c.muted} />
      </View>
      <Text
        accessibilityRole="header"
        aria-level={2}
        style={[s.h2, { textAlign: "center" }]}
      >
        {title}
      </Text>
      <Text style={[s.muted, { maxWidth: 400, textAlign: "center" }]}>
        {description}
      </Text>
      {action}
    </FadeInView>
  );
}

export function Gate({ children }: { children: ReactNode }) {
  const { session, loading } = useSession();
  const { colors: c } = useTheme();
  const { tr } = useI18n();
  const s = useStyles();
  if (loading)
    return (
      <View style={{ paddingVertical: space.xxl, alignItems: "center" }}>
        <ActivityIndicator
          color={c.ink}
          accessibilityLabel={tr("Đang khôi phục phiên", "Restoring session")}
        />
      </View>
    );
  if (!configured)
    return (
      <Card>
        <EmptyState
          icon="link"
          title={tr("Dịch vụ chưa sẵn sàng", "Service unavailable")}
          description={tr(
            "Vui lòng thử lại sau để tiếp tục tìm và giao trả đồ.",
            "Please try again shortly to continue finding and returning items.",
          )}
        />
      </Card>
    );
  if (!session)
    return (
      <FadeInView duration={360}>
        <Card>
          <View
            style={{
              gap: space.lg,
              alignItems: "flex-start",
              paddingVertical: space.md,
            }}
          >
            <View
              style={{
                width: 42,
                height: 42,
                borderRadius: radius.control,
                backgroundColor: c.surface,
                borderWidth: 1,
                borderColor: c.line,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon name="shield" size={20} color={c.ink} />
            </View>
            <View style={{ gap: 6 }}>
              <Text accessibilityRole="header" aria-level={2} style={s.h2}>
                {tr("Đăng nhập để tiếp tục", "Sign in to continue")}
              </Text>
              <Text style={[s.text, { maxWidth: 540, color: c.muted }]}>
                {tr(
                  "Tin đăng, hình ảnh và bằng chứng sở hữu chỉ dành cho tài khoản đã xác thực.",
                  "Reports, photos, and ownership proof are accessible only to verified accounts.",
                )}
              </Text>
            </View>
            <Link href="/auth" asChild>
              <Button
                title={tr("Đăng nhập / Tạo tài khoản", "Sign in / Create account")}
                icon="arrowUpRight"
                onPress={() => {}}
              />
            </Link>
          </View>
        </Card>
      </FadeInView>
    );
  return <>{children}</>;
}

export function useAction() {
  const { tr } = useI18n();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : tr("Thao tác thất bại", "Action failed"),
      );
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, setError, run };
}

export function Chips({
  value,
  options,
  onChange,
}: {
  value: string;
  options: Record<string, string>;
  onChange: (s: string) => void;
}) {
  const s = useStyles();
  return (
    <View style={s.row}>
      {Object.entries(options).map(([key, label]) => (
        <FilterChip
          key={key}
          label={label}
          selected={value === key}
          onPress={() => onChange(key)}
        />
      ))}
    </View>
  );
}

function FilterChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors: c } = useTheme();
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  return (
    <ScalePressable
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      aria-pressed={selected}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => ({
        minHeight: 34,
        maxWidth: "100%",
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: radius.sm,
        justifyContent: "center",
        backgroundColor: selected
          ? c.green
          : hovered || pressed
            ? c.surfaceHover
            : c.surface,
        borderWidth: 1,
        borderColor: selected
          ? c.green
          : focused
            ? c.focus
            : hovered
              ? c.inputLine
              : c.line,
      })}
    >
      <Text
        style={{
          color: selected ? c.onPrimary : c.ink,
          fontSize: 13,
          fontWeight: selected ? "600" : "500",
          lineHeight: 18,
        }}
      >
        {label}
      </Text>
    </ScalePressable>
  );
}

type ReportSummary = Pick<
  Report,
  "id" | "title" | "kind" | "category" | "area"
> &
  Partial<Report>;

export function ReportList({
  reports,
  compact = false,
  columns,
}: {
  reports: ReportSummary[];
  compact?: boolean;
  columns?: 1 | 2 | 3;
}) {
  const { width } = useWindowDimensions();
  const viewerId = useSession().session?.user.id;
  const ids = reports.map((report) => report.id).join(",");
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
  const [posters, setPosters] = useState<{
    viewerId: string;
    names: Record<string, string | null>;
  }>();
  const posterNames = posters?.viewerId === viewerId ? posters?.names : undefined;
  useEffect(() => {
    if (!ids || !viewerId) return;
    let alive = true;
    const reportIds = ids.split(",");
    supabase
      .from("media")
      .select("id,report_id")
      .in("report_id", reportIds)
      .order("created_at", { ascending: true })
      .then(({ data, error }) => {
        if (!alive || error) return;
        const next: Record<string, string> = {};
        for (const media of data ?? [])
          if (media.report_id && !next[media.report_id])
            next[media.report_id] = media.id;
        setThumbnails(next);
      });
    rpc<{ report_id: string; display_name: string | null }[]>(
      "report_author_names",
      { p_report_ids: reportIds },
    )
      .then((names) => {
        if (alive)
          setPosters({
            viewerId,
            names: Object.fromEntries(
              names.map((entry) => [entry.report_id, entry.display_name]),
            ),
          });
      })
      .catch(() => {
        if (alive) setPosters(undefined);
      });
    return () => {
      alive = false;
    };
  }, [ids, viewerId]);

  const cols = compact
    ? 1
    : columns
      ? width < breakpoints.mobile
        ? 1
        : columns
      : width >= breakpoints.wide
        ? 3
        : width >= breakpoints.mobile
          ? 2
          : 1;
  const gap = compact ? space.sm : 16;
  const colWidth =
    cols === 3 ? "32.1%" : cols === 2 ? "48.8%" : "100%";

  return (
    <View
      style={{
        flexDirection: cols === 1 ? "column" : "row",
        flexWrap: "wrap",
        alignItems: "stretch",
        gap,
      }}
    >
      {reports.map((report, index) => (
        <FadeInView
          key={report.id}
          delay={Math.min(index * 60, 360)}
          duration={420}
          distance={12}
          style={{
            width: colWidth,
            flexGrow: 0,
            flexShrink: 0,
            flexDirection: "column",
          }}
        >
          <ReportCard
            report={report}
            thumbnailId={thumbnails[report.id]}
            posterName={posterNames?.[report.id]}
            isOwnReport={Boolean(viewerId && report.owner_id === viewerId)}
            compact={compact}
            editorial={cols === 1 && !compact}
          />
        </FadeInView>
      ))}
    </View>
  );
}

function ReportPlaceholder({
  category,
  compact = false,
}: {
  category: string;
  compact?: boolean;
}) {
  const { colors: c } = useTheme();
  const { tr, categoryLabel } = useI18n();
  const s = useStyles();
  const name: IconName =
    category in { electronics: 1, documents: 1, keys: 1, bags: 1, pets: 1 }
      ? (category as IconName)
      : "package";
  return (
    <View
      style={[
        s.reportThumbnail,
        compact && {
          width: 64,
          height: 64,
          aspectRatio: 1,
          borderRadius: radius.sm,
        },
      ]}
    >
      <Icon name={name} size={compact ? 20 : 24} color={c.muted} />
      {!compact && (
        <Text style={[s.muted, { fontSize: 12 }]}>
          {tr("Chưa có ảnh", "No photo")} · {categoryLabel(category)}
        </Text>
      )}
    </View>
  );
}

export function ReportCard({
  report,
  thumbnailId,
  posterName,
  isOwnReport = false,
  compact = false,
  editorial = false,
}: {
  report: ReportSummary;
  thumbnailId?: string;
  posterName?: string | null;
  isOwnReport?: boolean;
  compact?: boolean;
  editorial?: boolean;
}) {
  const { colors: c, isDark } = useTheme();
  const { tr, categoryLabel, stateLabel, reasonLabel, dateLocale } = useI18n();
  const s = useStyles();
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  const isLost = report.kind === "LOST";

  const thumbnailStyle: StyleProp<ImageStyle> = compact
    ? { width: 64, height: 64 }
    : editorial
      ? { width: 112, height: 84 }
      : s.reportThumbnail;

  const dateText = report.occurred_at
    ? new Date(report.occurred_at).toLocaleDateString(dateLocale)
    : "";

  return (
    <Link
      href={{ pathname: "/report/[id]", params: { id: report.id } }}
      asChild
    >
      <Pressable
        accessibilityRole="link"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={StyleSheet.flatten([
          compact
            ? {
                flexDirection: "row" as const,
                alignItems: "center" as const,
                gap: space.md,
                paddingVertical: 10,
                paddingHorizontal: 10,
                borderRadius: radius.control,
                borderWidth: 1,
                borderColor: hovered ? c.inputLine : c.line,
                backgroundColor: hovered || pressed ? c.surface : c.card,
              }
            : s.reportCard,
          !compact &&
            hovered &&
            Platform.OS === "web" &&
            ({
              borderColor: isDark ? "#38383f" : c.inputLine,
              backgroundColor: isDark ? "#17171a" : c.surface,
              boxShadow: isDark
                ? "0 6px 20px rgba(0, 0, 0, 0.36)"
                : "0 4px 14px rgba(20, 20, 19, 0.05)",
            } as any),
          !compact && pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] },
          focused && {
            borderColor: c.focus,
            outlineColor: c.focus,
            outlineWidth: 1.5,
            outlineOffset: 2,
          },
        ])}
      >
        {!compact && (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: space.sm,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <StatusBadge
                label={isLost ? tr("Mất đồ", "Lost") : tr("Nhặt được", "Found")}
                tone={isLost ? "amber" : "emerald"}
              />
              <View
                style={{
                  backgroundColor: c.surface,
                  borderWidth: 1,
                  borderColor: c.line,
                  borderRadius: 5,
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                }}
              >
                <Text
                  style={{
                    fontSize: 11,
                    lineHeight: 14,
                    fontWeight: "600",
                    color: c.muted,
                  }}
                >
                  {categoryLabel(report.category)}
                </Text>
              </View>
            </View>
            <Text
              style={{
                fontFamily: font.mono,
                fontSize: 11.5,
                color: c.muted,
              }}
            >
              {dateText}
            </Text>
          </View>
        )}

        <View
          style={
            editorial
              ? { flexDirection: "row", gap: 14, alignItems: "flex-start", flex: 1 }
              : compact
                ? { flexDirection: "row", gap: 12, alignItems: "center", flex: 1 }
                : { gap: 12, flex: 1 }
          }
        >
          {(!editorial || Boolean(thumbnailId)) && (
            <View
              style={{
                borderRadius: compact ? radius.sm : radius.control,
                borderWidth: 1,
                borderColor: c.line,
                overflow: "hidden",
              }}
            >
              <View
                style={
                  hovered && !compact && Platform.OS === "web"
                    ? { transform: [{ scale: 1.035 }] }
                    : undefined
                }
              >
                {thumbnailId ? (
                  <PrivatePhoto
                    key={thumbnailId}
                    id={thumbnailId}
                    style={thumbnailStyle}
                    label={`${tr("Ảnh bài đăng", "Report photo")}: ${report.title}`}
                    fallback={
                      <ReportPlaceholder
                        category={report.category}
                        compact={compact || editorial}
                      />
                    }
                  />
                ) : (
                  <ReportPlaceholder
                    category={report.category}
                    compact={compact || editorial}
                  />
                )}
              </View>
            </View>
          )}

          <View style={s.reportContent}>
            {compact && (
              <View style={[s.row, { justifyContent: "space-between" }]}>
                <StatusBadge
                  label={isLost ? tr("Mất đồ", "Lost") : tr("Nhặt được", "Found")}
                  tone={isLost ? "amber" : "emerald"}
                />
                <Text style={[s.muted, { fontSize: 11.5 }]}>
                  {categoryLabel(report.category)}
                </Text>
              </View>
            )}
            <Text
              accessibilityRole="header"
              aria-level={3}
              style={{
                fontSize: compact ? 14 : 16,
                lineHeight: compact ? 20 : 22,
                fontWeight: "700",
                letterSpacing: -0.2,
                color: c.ink,
              }}
              numberOfLines={2}
            >
              {report.title}
            </Text>
            <View style={[s.row, { flexWrap: "nowrap" }]}>
              <Icon name="user" size={14} color={c.muted} />
              <Text style={s.muted} numberOfLines={1}>
                {tr("Người đăng: ", "Posted by: ")}
                <Text style={{ color: c.ink, fontWeight: "600" }}>
                  {posterName ||
                    (isOwnReport
                      ? tr("Bạn", "You")
                      : tr("Người dùng LostLink", "LostLink user"))}
                </Text>
              </Text>
            </View>
            {!compact && Boolean(report.description) && (
              <Text
                style={[s.muted, { fontSize: 13.5, lineHeight: 20 }]}
                numberOfLines={2}
              >
                {report.description}
              </Text>
            )}
            {Boolean(report.reasons?.length) && (
              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  gap: 5,
                  marginTop: 2,
                }}
              >
                {report.reasons!.slice(0, 3).map((reason) => (
                  <View
                    key={reason}
                    style={{
                      backgroundColor: c.surface,
                      borderWidth: 1,
                      borderColor: c.line,
                      borderRadius: 5,
                      paddingHorizontal: 7,
                      paddingVertical: 2,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 4,
                    }}
                  >
                    <Icon name="sparkles" size={10} color={c.emerald} />
                    <Text
                      style={{
                        fontSize: 11,
                        lineHeight: 15,
                        fontWeight: "600",
                        color: c.ink,
                      }}
                    >
                      {reasonLabel(reason)}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        </View>

        {!compact && (
          <View
            style={{
              marginTop: "auto",
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: space.sm,
              paddingTop: 10,
              borderTopWidth: 1,
              borderTopColor: c.line,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                flex: 1,
                minWidth: 0,
              }}
            >
              <View
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: 4,
                  backgroundColor: c.surface,
                  borderWidth: 1,
                  borderColor: c.line,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Icon name="pin" size={11} color={c.muted} />
              </View>
              <Text
                style={[s.muted, { fontSize: 12.5, flex: 1 }]}
                numberOfLines={1}
              >
                {report.area || tr("Chưa có khu vực", "No area specified")}
              </Text>
            </View>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
            >
              {report.status && report.status !== "open" && (
                <Text style={[s.muted, { fontSize: 12 }]}>
                  {stateLabel(
                    reportStatusKey(report.status, report.return_unverified),
                  )}{" "}
                  ·{" "}
                </Text>
              )}
              <View
                style={
                  hovered && Platform.OS === "web"
                    ? { transform: [{ translateX: 4 }] }
                    : undefined
                }
              >
                <Text
                  style={[
                    s.muted,
                    {
                      fontSize: 12,
                      fontWeight: "600",
                      color: hovered ? c.ink : c.muted,
                    },
                  ]}
                >
                  {tr("Chi tiết →", "Details →")}
                </Text>
              </View>
            </View>
          </View>
        )}
      </Pressable>
    </Link>
  );
}

export function PrivatePhoto({
  id,
  style,
  label,
  fallback,
}: {
  id: string;
  style?: StyleProp<ImageStyle>;
  label?: string;
  fallback?: ReactNode;
}) {
  const s = useStyles();
  const { tr } = useI18n();
  const resolvedLabel = label ?? tr("Ảnh đồ vật riêng tư", "Private item photo");
  const [photo, setPhoto] = useState({ id: "", uri: "", failed: false });
  const uri = photo.id === id ? photo.uri : "";
  const failed = photo.id === id && photo.failed;
  useEffect(() => {
    let alive = true;
    api(`/media/${id}`)
      .then((r) => r.blob())
      .then(
        (blob) =>
          new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          }),
      )
      .then((value) => {
        if (alive) setPhoto({ id, uri: value, failed: false });
      })
      .catch(() => {
        if (alive) setPhoto({ id, uri: "", failed: true });
      });
    return () => {
      alive = false;
    };
  }, [id]);
  return uri && !failed ? (
    <Image
      source={{ uri }}
      style={style || s.photo}
      resizeMode="cover"
      accessibilityLabel={resolvedLabel}
      onError={() => setPhoto({ id, uri: "", failed: true })}
    />
  ) : fallback ? (
    <>{fallback}</>
  ) : (
    <Text style={s.muted}>
      {failed
        ? tr("Không tải được ảnh", "Failed to load photo")
        : tr("Đang tải ảnh…", "Loading photo…")}
    </Text>
  );
}

/** Local date/time entry shared by reports and appointments. */
export function DateTimeFields({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const s = useStyles();
  const { tr } = useI18n();
  const initial = value ? new Date(value) : null;
  const formatDate = (d: Date) =>
    `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
  const formatTime = (d: Date) =>
    `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const [day, setDay] = useState(
    initial && !isNaN(initial.getTime()) ? formatDate(initial) : "",
  );
  const [time, setTime] = useState(
    initial && !isNaN(initial.getTime()) ? formatTime(initial) : "",
  );
  const [previousValue, setPreviousValue] = useState(value);
  if (previousValue !== value) {
    setPreviousValue(value);
    const next = value ? new Date(value) : null;
    if (next && !isNaN(next.getTime())) {
      setDay(formatDate(next));
      setTime(formatTime(next));
    }
  }
  function emit(nextDay: string, nextTime: string) {
    const parts = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(nextDay),
      clock = /^(\d{2}):(\d{2})$/.exec(nextTime);
    if (!parts || !clock) {
      onChange("");
      return;
    }
    const [, dd, mm, yyyy] = parts,
      [, hh, min] = clock;
    const d = new Date(+yyyy, +mm - 1, +dd, +hh, +min);
    if (
      d.getFullYear() !== +yyyy ||
      d.getMonth() !== +mm - 1 ||
      d.getDate() !== +dd ||
      +hh > 23 ||
      +min > 59
    ) {
      onChange("");
      return;
    }
    onChange(d.toISOString());
  }
  return (
    <View style={s.row}>
      <View style={{ flexGrow: 1, minWidth: 150 }}>
        <Field
          label={`${label} · ${tr("ngày", "date")}`}
          placeholder="DD/MM/YYYY"
          value={day}
          maxLength={10}
          onChangeText={(str) => {
            setDay(str);
            emit(str, time);
          }}
        />
      </View>
      <View style={{ flexGrow: 1, minWidth: 120 }}>
        <Field
          label={`${label} · ${tr("giờ", "time")}`}
          placeholder="HH:mm"
          value={time}
          maxLength={5}
          onChangeText={(str) => {
            setTime(str);
            emit(day, str);
          }}
        />
      </View>
    </View>
  );
}

/** Accessible pagination bar with crisp 6px square controls. */
export function Pagination({
  page,
  totalPages,
  totalItems,
  busy = false,
  onChange,
}: {
  page: number;
  totalPages: number;
  totalItems?: number | null;
  busy?: boolean;
  onChange: (nextPage: number) => void;
}) {
  const { colors: c } = useTheme();
  const { tr } = useI18n();
  const s = useStyles();
  if (totalPages <= 1) return null;

  const pages: (number | "ellipsis")[] = [];
  for (let p = 1; p <= totalPages; p++) {
    const isEdge = p === 1 || p === totalPages;
    const isNear = Math.abs(p - page) <= 1;
    if (isEdge || isNear) {
      pages.push(p);
    } else if (pages[pages.length - 1] !== "ellipsis") {
      pages.push("ellipsis");
    }
  }

  return (
    <View
      accessibilityRole="summary"
      style={{
        marginTop: space.md,
        paddingTop: space.lg,
        borderTopWidth: 1,
        borderTopColor: c.line,
        alignItems: "center",
        gap: space.sm,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
        }}
      >
        <ScalePressable
          scaleTo={0.98}
          accessibilityRole="button"
          accessibilityLabel={tr("Trang trước", "Previous page")}
          accessibilityState={{ disabled: busy || page <= 1 }}
          disabled={busy || page <= 1}
          onPress={() => onChange(page - 1)}
          style={({ pressed }) => ({
            minHeight: 34,
            paddingHorizontal: 12,
            borderRadius: radius.sm,
            backgroundColor: c.card,
            borderWidth: 1,
            borderColor: c.line,
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            opacity: busy || page <= 1 ? 0.38 : pressed ? 0.75 : 1,
          })}
        >
          <Icon name="arrowLeft" size={14} color={c.ink} />
          <Text style={{ fontSize: 13, fontWeight: "600", color: c.ink }}>
            {tr("Trước", "Prev")}
          </Text>
        </ScalePressable>

        {pages.map((item, idx) =>
          item === "ellipsis" ? (
            <Text
              key={`e-${idx}`}
              style={{
                paddingHorizontal: 4,
                fontSize: 13,
                color: c.muted,
                fontFamily: font.mono,
              }}
            >
              …
            </Text>
          ) : (
            <ScalePressable
              key={item}
              scaleTo={0.97}
              accessibilityRole="button"
              accessibilityLabel={`${tr("Trang", "Page")} ${item}`}
              accessibilityState={{ selected: item === page, disabled: busy }}
              disabled={busy || item === page}
              onPress={() => onChange(item)}
              style={({ pressed }) => ({
                minWidth: 34,
                minHeight: 34,
                paddingHorizontal: 10,
                borderRadius: radius.sm,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor:
                  item === page
                    ? c.green
                    : pressed
                      ? c.surfaceHover
                      : c.card,
                borderWidth: 1,
                borderColor: item === page ? c.green : c.line,
                opacity: busy && item !== page ? 0.55 : 1,
              })}
            >
              <Text
                style={{
                  fontFamily: font.mono,
                  fontSize: 12.5,
                  fontWeight: item === page ? "700" : "500",
                  color: item === page ? c.onPrimary : c.ink,
                }}
              >
                {item}
              </Text>
            </ScalePressable>
          ),
        )}

        <ScalePressable
          scaleTo={0.98}
          accessibilityRole="button"
          accessibilityLabel={tr("Trang sau", "Next page")}
          accessibilityState={{ disabled: busy || page >= totalPages }}
          disabled={busy || page >= totalPages}
          onPress={() => onChange(page + 1)}
          style={({ pressed }) => ({
            minHeight: 34,
            paddingHorizontal: 12,
            borderRadius: radius.sm,
            backgroundColor: c.card,
            borderWidth: 1,
            borderColor: c.line,
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            opacity: busy || page >= totalPages ? 0.38 : pressed ? 0.75 : 1,
          })}
        >
          <Text style={{ fontSize: 13, fontWeight: "600", color: c.ink }}>
            {tr("Sau", "Next")}
          </Text>
          <Icon name="arrowRight" size={14} color={c.ink} />
        </ScalePressable>
      </View>

      <Text style={[s.muted, { fontSize: 12, fontFamily: font.mono }]}>
        {tr("Trang", "Page")} {page}/{totalPages}
        {typeof totalItems === "number"
          ? ` · ${totalItems} ${tr("mục", "items")}`
          : ""}
      </Text>
    </View>
  );
}
