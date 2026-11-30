import { useEffect, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Image,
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
} from "react-native";
import { Link } from "expo-router";
import { useSession } from "./session";
import {
  api,
  configured,
  supabase,
  type Report,
  categories,
  states,
} from "./client";
import { colors, space, radius, breakpoints } from "./theme";
import { Icon, type IconName } from "./icons";
export { colors } from "./theme";

export const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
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
    backgroundColor: colors.card,
    borderRadius: radius.card,
    padding: space.xl,
    gap: space.lg,
    borderWidth: 1,
    borderColor: colors.line,
  },
  title: {
    fontSize: 32,
    lineHeight: 42,
    fontWeight: "700",
    letterSpacing: -0.6,
    color: colors.ink,
    flexShrink: 1,
  },
  h2: {
    fontSize: 20,
    lineHeight: 28,
    fontWeight: "700",
    color: colors.ink,
    flexShrink: 1,
  },
  text: { fontSize: 16, lineHeight: 25, color: colors.ink, flexShrink: 1 },
  muted: { fontSize: 14, color: colors.muted, lineHeight: 22, flexShrink: 1 },
  input: {
    borderWidth: 1,
    borderColor: colors.inputLine,
    backgroundColor: colors.card,
    borderRadius: radius.control,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    fontSize: 16,
    lineHeight: 24,
    color: colors.ink,
    minHeight: 50,
    minWidth: 0,
  },
  button: {
    backgroundColor: colors.green,
    borderRadius: radius.control,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: space.sm,
    minHeight: 48,
    minWidth: 48,
    borderWidth: 1,
    borderColor: "transparent",
  },
  buttonText: {
    color: colors.card,
    fontWeight: "600",
    fontSize: 15,
    lineHeight: 22,
    flexShrink: 1,
    textAlign: "center",
  },
  secondary: { backgroundColor: colors.card, borderColor: colors.line },
  error: { color: colors.red, fontSize: 14, lineHeight: 22, flexShrink: 1 },
  pill: {
    backgroundColor: colors.greenSoft,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    color: colors.green,
    overflow: "hidden",
  },
  photo: {
    width: 240,
    maxWidth: "100%",
    height: 180,
    borderRadius: radius.control,
    backgroundColor: colors.greenSoft,
  },
  reportCard: {
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    borderRadius: radius.card,
    overflow: "hidden",
  },
  reportThumbnail: {
    width: "100%",
    height: 190,
    backgroundColor: colors.greenSoft,
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
    overflow: "hidden",
  },
  reportContent: { padding: space.lg, gap: space.md, minWidth: 0, flex: 1 },
  label: { fontSize: 14, fontWeight: "600", lineHeight: 22, color: colors.ink },
  separator: { height: 1, backgroundColor: colors.line },
});

export function Page({
  title,
  subtitle,
  children,
  narrow = false,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  narrow?: boolean;
}) {
  const { width } = useWindowDimensions();
  const compact = width < breakpoints.tablet;
  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={{ flexGrow: 1 }}
      keyboardShouldPersistTaps="handled"
    >
      <View
        style={[
          styles.container,
          {
            padding: compact ? space.lg : space.xxl,
            paddingTop: compact ? space.xl : 40,
          },
          narrow && { maxWidth: 544 },
        ]}
      >
        {Boolean(title) && (
          <View style={{ gap: space.sm }}>
            <Text
              accessibilityRole="header"
              aria-level={1}
              style={[
                styles.title,
                compact && { fontSize: 27, lineHeight: 36 },
              ]}
            >
              {title}
            </Text>
            {Boolean(subtitle) && <Text style={styles.muted}>{subtitle}</Text>}
          </View>
        )}
        {children}
        <View
          style={{ marginTop: "auto", paddingTop: space.xl, gap: space.sm }}
        >
          <View style={styles.separator} />
          <View
            style={[
              styles.row,
              { justifyContent: "space-between", paddingVertical: space.sm },
            ]}
          >
            <Text style={styles.muted}>
              LostLink · Kết nối để đồ vật trở về
            </Text>
            <View style={styles.row}>
              <Icon name="shield" size={16} color={colors.muted} />
              <Text style={styles.muted}>Bằng chứng sở hữu luôn riêng tư</Text>
            </View>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
export function Card({ children }: { children: ReactNode }) {
  const { width } = useWindowDimensions();
  return (
    <View
      style={[styles.card, width < breakpoints.tablet && { padding: space.lg }]}
    >
      {children}
    </View>
  );
}
export function Button({
  title,
  onPress,
  secondary = false,
  disabled = false,
  icon,
  fullWidth = false,
  loading = false,
}: {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
  icon?: IconName;
  fullWidth?: boolean;
  loading?: boolean;
}) {
  const [hovered, setHovered] = useState(false),
    [focused, setFocused] = useState(false);
  const blocked = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: blocked, busy: loading }}
      disabled={blocked}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [
        styles.button,
        secondary && styles.secondary,
        fullWidth && { width: "100%" },
        (hovered || pressed) &&
          !blocked && {
            backgroundColor: secondary ? colors.greenSoft : colors.greenHover,
          },
        focused && {
          borderColor: colors.focus,
          outlineColor: colors.focus,
          outlineWidth: 2,
          outlineOffset: 3,
        },
        blocked && { opacity: 0.5 },
      ]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={secondary ? colors.green : colors.card}
        />
      ) : icon ? (
        <Icon
          name={icon}
          size={18}
          color={secondary ? colors.green : colors.card}
        />
      ) : null}
      <Text style={[styles.buttonText, secondary && { color: colors.ink }]}>
        {title}
      </Text>
    </Pressable>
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
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: space.sm, minWidth: 0 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        {...props}
        accessibilityLabel={label}
        placeholderTextColor={colors.placeholder}
        selectionColor={colors.green}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        style={[
          styles.input,
          props.multiline && { minHeight: 112, textAlignVertical: "top" },
          focused && {
            borderColor: colors.focus,
            outlineColor: colors.focus,
            outlineWidth: 2,
            outlineOffset: 2,
          },
          props.editable === false && { backgroundColor: colors.bg },
          style,
        ]}
      />
      {Boolean(hint) && <Text style={styles.muted}>{hint}</Text>}
    </View>
  );
}
export function ErrorText({ error }: { error: string }) {
  return error ? (
    <View
      style={{
        backgroundColor: colors.redSoft,
        borderRadius: radius.control,
        padding: space.md,
      }}
    >
      <Text accessibilityRole="alert" style={styles.error}>
        {error}
      </Text>
    </View>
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
  return (
    <View
      style={{
        paddingVertical: space.xxl,
        alignItems: "center",
        gap: space.md,
      }}
    >
      <Icon name={icon} size={36} color={colors.muted} />
      <Text
        accessibilityRole="header"
        aria-level={2}
        style={[styles.h2, { textAlign: "center" }]}
      >
        {title}
      </Text>
      <Text style={[styles.muted, { maxWidth: 400, textAlign: "center" }]}>
        {description}
      </Text>
      {action}
    </View>
  );
}
export function Gate({ children }: { children: ReactNode }) {
  const { session, loading } = useSession();
  if (loading)
    return (
      <ActivityIndicator
        color={colors.green}
        accessibilityLabel="Đang khôi phục phiên"
      />
    );
  if (!configured)
    return (
      <Card>
        <EmptyState
          icon="link"
          title="Dịch vụ chưa sẵn sàng"
          description="Vui lòng thử lại sau để tiếp tục tìm và giao trả đồ."
        />
      </Card>
    );
  if (!session)
    return (
      <Card>
        <View
          style={{
            gap: space.lg,
            alignItems: "flex-start",
            paddingVertical: space.lg,
          }}
        >
          <Icon name="shield" size={36} color={colors.green} />
          <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
            Đăng nhập để tiếp tục
          </Text>
          <Text style={[styles.text, { maxWidth: 560 }]}>
            Tin đăng, hình ảnh và bằng chứng chỉ dành cho tài khoản đã xác thực.
          </Text>
          <Link href="/auth" asChild>
            <Button
              title="Đăng nhập / Tạo tài khoản"
              icon="arrowRight"
              onPress={() => {}}
            />
          </Link>
        </View>
      </Card>
    );
  return <>{children}</>;
}
export function useAction() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Thao tác thất bại");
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
  return (
    <View style={styles.row}>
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
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => ({
        minHeight: 48,
        maxWidth: "100%",
        paddingHorizontal: space.lg,
        paddingVertical: space.md,
        borderRadius: radius.control,
        justifyContent: "center",
        backgroundColor: selected
          ? colors.green
          : pressed
            ? colors.greenSoft
            : colors.card,
        borderWidth: 1,
        borderColor: selected || focused ? colors.green : colors.line,
        ...(focused
          ? { outlineColor: colors.focus, outlineWidth: 2, outlineOffset: 2 }
          : {}),
      })}
    >
      <Text
        style={{
          color: selected ? colors.card : colors.ink,
          fontSize: 14,
          fontWeight: selected ? "600" : "400",
          lineHeight: 22,
        }}
      >
        {label}
      </Text>
    </Pressable>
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
}: {
  reports: ReportSummary[];
  compact?: boolean;
}) {
  const { width } = useWindowDimensions();
  const ids = reports.map((report) => report.id).join(",");
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
  useEffect(() => {
    let alive = true;
    if (ids)
      supabase
        .from("media")
        .select("id,report_id")
        .in("report_id", ids.split(","))
        .order("created_at", { ascending: true })
        .then(({ data, error }) => {
          if (!alive || error) return;
          const next: Record<string, string> = {};
          for (const media of data ?? [])
            if (media.report_id && !next[media.report_id])
              next[media.report_id] = media.id;
          setThumbnails(next);
        });
    return () => {
      alive = false;
    };
  }, [ids]);
  return (
    <View
      style={{
        flexDirection: compact ? "column" : "row",
        flexWrap: "wrap",
        gap: space.lg,
      }}
    >
      {reports.map((report) => (
        <View
          key={report.id}
          style={{
            width: !compact && width >= breakpoints.tablet ? "48.8%" : "100%",
            flexGrow: compact ? 0 : 1,
            maxWidth: !compact && width >= breakpoints.tablet ? "50%" : "100%",
          }}
        >
          <ReportCard
            report={report}
            thumbnailId={thumbnails[report.id]}
            compact={compact}
          />
        </View>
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
  const name: IconName =
    category in { electronics: 1, documents: 1, keys: 1, bags: 1, pets: 1 }
      ? (category as IconName)
      : "package";
  return (
    <View
      style={[
        styles.reportThumbnail,
        compact && { width: 80, height: 80, borderRadius: radius.control },
      ]}
    >
      <Icon name={name} size={compact ? 28 : 44} color={colors.green} />
      {!compact && (
        <Text style={styles.muted}>
          Chưa có ảnh · {categories[category] || "Đồ vật"}
        </Text>
      )}
    </View>
  );
}
export function ReportCard({
  report,
  thumbnailId,
  compact = false,
}: {
  report: ReportSummary;
  thumbnailId?: string;
  compact?: boolean;
}) {
  const [focused, setFocused] = useState(false),
    [hovered, setHovered] = useState(false),
    [pressed, setPressed] = useState(false);
  const thumbnailStyle: StyleProp<ImageStyle> = compact
    ? { width: 80, height: 80, borderRadius: radius.control }
    : styles.reportThumbnail;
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
                gap: space.lg,
                paddingVertical: space.md,
                borderBottomWidth: 1,
                borderBottomColor: colors.line,
              }
            : styles.reportCard,
          (hovered || pressed) && {
            backgroundColor: colors.greenSoft,
            borderColor: colors.inputLine,
          },
          focused && {
            outlineColor: colors.focus,
            outlineWidth: 2,
            outlineOffset: 3,
          },
        ])}
      >
        {thumbnailId ? (
          <PrivatePhoto
            key={thumbnailId}
            id={thumbnailId}
            style={thumbnailStyle}
            label={`Ảnh bài đăng: ${report.title}`}
            fallback={
              <ReportPlaceholder category={report.category} compact={compact} />
            }
          />
        ) : (
          <ReportPlaceholder category={report.category} compact={compact} />
        )}
        <View style={[styles.reportContent, compact && { padding: 0 }]}>
          <View style={[styles.row, { justifyContent: "space-between" }]}>
            <Text
              style={[
                styles.pill,
                {
                  fontSize: 12,
                  lineHeight: 18,
                  fontWeight: "600",
                  paddingVertical: space.xs,
                  backgroundColor:
                    report.kind === "LOST"
                      ? colors.amberSoft
                      : colors.greenSoft,
                  color: report.kind === "LOST" ? colors.amber : colors.green,
                },
              ]}
            >
              {report.kind === "LOST" ? "Mất đồ" : "Nhặt được"}
            </Text>
            <Text style={styles.muted}>{categories[report.category]}</Text>
          </View>
          <Text
            accessibilityRole="header"
            aria-level={3}
            style={[styles.h2, { fontSize: 18, lineHeight: 26 }]}
            numberOfLines={2}
          >
            {report.title}
          </Text>
          <View
            style={{
              flexDirection: "row" as const,
              gap: space.sm,
              alignItems: "flex-start",
            }}
          >
            <Icon name="pin" size={16} color={colors.muted} />
            <Text style={[styles.muted, { flex: 1 }]}>
              {report.area || "Chưa có khu vực"}
            </Text>
          </View>
          {!compact && (
            <View style={[styles.row, { justifyContent: "space-between" }]}>
              <Text style={styles.muted}>
                {report.occurred_at
                  ? new Date(report.occurred_at).toLocaleDateString("vi-VN")
                  : ""}
                {report.status && report.status !== "open"
                  ? ` · ${states[report.status]}`
                  : ""}
              </Text>
              <Icon name="arrowRight" size={18} color={colors.green} />
            </View>
          )}
        </View>
      </Pressable>
    </Link>
  );
}
export function PrivatePhoto({
  id,
  style,
  label = "Ảnh đồ vật riêng tư",
  fallback,
}: {
  id: string;
  style?: StyleProp<ImageStyle>;
  label?: string;
  fallback?: ReactNode;
}) {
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
      style={[styles.photo, style]}
      resizeMode="cover"
      accessibilityLabel={label}
      onError={() => setPhoto({ id, uri: "", failed: true })}
    />
  ) : fallback ? (
    <>{fallback}</>
  ) : (
    <Text style={styles.muted}>
      {failed ? "Không tải được ảnh" : "Đang tải ảnh…"}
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
  // Sync an externally loaded date while preserving partial user input.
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
    <View style={styles.row}>
      <View style={{ flexGrow: 1, minWidth: 150 }}>
        <Field
          label={`${label} · ngày`}
          placeholder="DD/MM/YYYY"
          value={day}
          maxLength={10}
          onChangeText={(s) => {
            setDay(s);
            emit(s, time);
          }}
        />
      </View>
      <View style={{ flexGrow: 1, minWidth: 120 }}>
        <Field
          label={`${label} · giờ`}
          placeholder="HH:mm"
          value={time}
          maxLength={5}
          onChangeText={(s) => {
            setTime(s);
            emit(day, s);
          }}
        />
      </View>
    </View>
  );
}
