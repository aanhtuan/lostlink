import { useCallback, useState } from "react";
import { Platform, Text, View } from "react-native";
import { Link, router, useFocusEffect } from "expo-router";
import { rpc, supabase } from "../src/client";
import {
  AccountAccountability,
  type AccountSummary,
} from "../src/Accountability";
import { useSession } from "../src/session";
import {
  font,
  radius,
  space,
  useTheme,
  type ThemePreference,
} from "../src/theme";
import { Icon, type IconName } from "../src/icons";
import { FadeInView, ScalePressable } from "../src/motion";
import {
  Button,
  Card,
  ErrorText,
  Field,
  Gate,
  Page,
  StatusBadge,
  useAction,
  useI18n,
  useStyles,
} from "../src/ui";
import { type Locale } from "../src/i18n";

const themeOptions: {
  key: ThemePreference;
  vi: string;
  en: string;
  icon: IconName;
}[] = [
  { key: "light", vi: "Sáng", en: "Light", icon: "sun" },
  { key: "dark", vi: "Tối", en: "Dark", icon: "moon" },
  { key: "system", vi: "Hệ thống", en: "System", icon: "monitor" },
];

const langOptions: { key: Locale; label: string; code: string }[] = [
  { key: "vi", label: "Tiếng Việt", code: "VN" },
  { key: "en", label: "English", code: "EN" },
];

export default function Account() {
  const { tr } = useI18n();
  return (
    <Page
      title={tr("Tài khoản", "Account")}
      subtitle={tr(
        "Quản lý thông tin đăng nhập, giao diện, ngôn ngữ và bảo mật tài khoản.",
        "Manage your profile, theme, language, and account security.",
      )}
      narrow
    >
      <Gate>
        <Details />
      </Gate>
    </Page>
  );
}

function AppearanceCard() {
  const { colors, preference, setPreference, mode } = useTheme();
  const { locale, setLocale, tr } = useI18n();
  const s = useStyles();

  return (
    <FadeInView delay={60} duration={280}>
      <Card>
        <View style={{ gap: 4 }}>
          <Text accessibilityRole="header" aria-level={2} style={s.h2}>
            {tr("Giao diện & Ngôn ngữ", "Appearance & Language")}
          </Text>
          <Text style={s.muted}>
            {tr(
              `Đang dùng chế độ ${mode === "dark" ? "Tối" : "Sáng"} · Tiếng Việt. Bạn cũng có thể đổi nhanh trên thanh điều hướng.`,
              `Currently using ${mode === "dark" ? "Dark" : "Light"} mode · English. You can also switch quickly from the top navbar.`,
            )}
          </Text>
        </View>
        <View style={{ gap: 6 }}>
          <Text style={s.label}>{tr("Chế độ màu", "Color theme")}</Text>
          <View style={{ flexDirection: "row", gap: space.sm }}>
            {themeOptions.map((opt) => {
              const active = preference === opt.key;
              const optLabel = tr(opt.vi, opt.en);
              return (
                <ScalePressable
                  key={opt.key}
                  scaleTo={0.98}
                  containerStyle={{ flex: 1, minWidth: 0 }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={optLabel}
                  onPress={() => setPreference(opt.key)}
                  style={{
                    minHeight: 44,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    borderRadius: radius.sm,
                    backgroundColor: active ? colors.green : colors.surface,
                    borderWidth: 1,
                    borderColor: active ? colors.green : colors.line,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    flexWrap: "wrap",
                  }}
                >
                  <Icon
                    name={opt.icon}
                    size={14}
                    color={active ? colors.onPrimary : colors.muted}
                  />
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: active ? "700" : "500",
                      color: active ? colors.onPrimary : colors.ink,
                    }}
                  >
                    {optLabel}
                  </Text>
                </ScalePressable>
              );
            })}
          </View>
        </View>

        <View style={{ gap: 6 }}>
          <Text style={s.label}>
            {tr("Ngôn ngữ hiển thị", "Display language")}
          </Text>
          <View style={{ flexDirection: "row", gap: space.sm }}>
            {langOptions.map((opt) => {
              const active = locale === opt.key;
              return (
                <ScalePressable
                  key={opt.key}
                  scaleTo={0.98}
                  containerStyle={{ flex: 1, minWidth: 0 }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={opt.label}
                  onPress={() => setLocale(opt.key)}
                  style={{
                    minHeight: 44,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    borderRadius: radius.sm,
                    backgroundColor: active ? colors.green : colors.surface,
                    borderWidth: 1,
                    borderColor: active ? colors.green : colors.line,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 7,
                    flexWrap: "wrap",
                  }}
                >
                  <Text
                    style={{
                      fontFamily: font.mono,
                      fontSize: 11.5,
                      fontWeight: "700",
                      color: active ? colors.onPrimary : colors.muted,
                    }}
                  >
                    {opt.code}
                  </Text>
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: active ? "700" : "500",
                      color: active ? colors.onPrimary : colors.ink,
                    }}
                  >
                    {opt.label}
                  </Text>
                </ScalePressable>
              );
            })}
          </View>
        </View>
      </Card>
    </FadeInView>
  );
}

function Details() {
  const { session } = useSession();
  const { colors } = useTheme();
  const { tr } = useI18n();
  const s = useStyles();
  const userId = session?.user.id;
  const [account, setAccount] = useState<{
    displayName: string;
    isAdmin: boolean;
  } | null>(null);
  const [accountError, setAccountError] = useState("");
  const [password, setPassword] = useState(""),
    [notice, setNotice] = useState("");
  const a = useAction();

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setAccount(null);
      setAccountError("");
      if (userId) {
        rpc<AccountSummary>("my_accountability")
          .then((profile) => {
            if (active)
              setAccount({
                displayName: profile.display_name,
                isAdmin: profile.is_admin,
              });
          })
          .catch(() => {
            if (active)
              setAccountError(
                "Không thể tải thông tin tài khoản. Vui lòng thử lại.",
              );
          });
      }
      return () => {
        active = false;
      };
    }, [userId]),
  );

  const displayName =
    account?.displayName || tr("Tài khoản LostLink", "LostLink Account");
  const initial = displayName.slice(0, 1).toUpperCase();

  return (
    <>
      <FadeInView duration={280}>
        <Card>
          <View style={[s.row, { gap: space.md }]}>
            <View
              style={{
                width: 42,
                height: 42,
                borderRadius: radius.control,
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.line,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text
                style={{
                  fontFamily: font.mono,
                  fontSize: 17,
                  fontWeight: "700",
                  color: colors.ink,
                }}
              >
                {initial}
              </Text>
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <Text accessibilityRole="header" aria-level={2} style={s.h2}>
                {displayName}
              </Text>
              <Text style={s.muted}>{session?.user.email}</Text>
            </View>
          </View>

          <View style={s.row}>
            {account && (
              <StatusBadge
                label={
                  account.isAdmin
                    ? tr("Vai trò: Quản trị viên", "Role: Administrator")
                    : tr("Vai trò: Người dùng", "Role: Member")
                }
                tone={account.isAdmin ? "emerald" : "neutral"}
              />
            )}
            <StatusBadge
              label={
                session?.user.email_confirmed_at
                  ? tr("Email: Đã xác thực", "Email: Verified")
                  : tr("Email: Chưa xác thực", "Email: Unverified")
              }
              tone={session?.user.email_confirmed_at ? "emerald" : "amber"}
              dot
            />
          </View>

          <ErrorText error={accountError} />
          <View style={s.separator} />

          <Field
            label={tr(
              "Mật khẩu mới (ít nhất 8 ký tự)",
              "New password (at least 8 characters)",
            )}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />
          <Button
            title={tr("Đổi mật khẩu", "Update password")}
            secondary
            disabled={a.busy || password.length < 8}
            onPress={() =>
              a.run(async () => {
                const { error } = await supabase.auth.updateUser({ password });
                if (error) throw error;
                setNotice(tr("Đã đổi mật khẩu.", "Password updated."));
                setPassword("");
              })
            }
          />
          {Boolean(notice) && (
            <View
              style={{
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.line,
                borderRadius: radius.control,
                padding: space.md,
              }}
            >
              <Text style={s.text}>{notice}</Text>
            </View>
          )}
          {Platform.OS === "web" && account?.isAdmin && (
            <Link
              href="/admin"
              style={[s.text, { color: colors.ink, fontWeight: "600" }]}
            >
              {tr("Quản trị →", "Admin console →")}
            </Link>
          )}
          <ErrorText error={a.error} />
          <Button
            title={tr("Đăng xuất", "Sign out")}
            disabled={a.busy}
            onPress={() =>
              a.run(async () => {
                const { error } = await supabase.auth.signOut();
                if (error) throw error;
                router.replace("/");
              })
            }
          />
        </Card>
      </FadeInView>

      <AppearanceCard />
      <AccountAccountability />
    </>
  );
}
