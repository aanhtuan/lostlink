import { useEffect, useRef, useState } from "react";
import { Platform, Text, View } from "react-native";
import * as Linking from "expo-linking";
import { router } from "expo-router";
import { rpc, supabase } from "../src/client";
import { space, useTheme } from "../src/theme";
import { FadeInView } from "../src/motion";
import {
  Button,
  Card,
  Chips,
  ErrorText,
  Field,
  Page,
  useAction,
  useI18n,
  useStyles,
} from "../src/ui";

async function openSignedInHome() {
  const admin =
    Platform.OS === "web" &&
    (await rpc<boolean>("is_admin").catch(() => false));
  router.replace(admin ? "/admin" : "/");
}

export default function Auth() {
  const { colors } = useTheme();
  const { tr } = useI18n();
  const s = useStyles();
  const [mode, setMode] = useState("login"),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [name, setName] = useState(""),
    [notice, setNotice] = useState("");
  const a = useAction();
  const handledUrl = useRef<string | null>(null);
  const url = Linking.useURL();
  const redirect = Linking.createURL("/auth");

  useEffect(() => {
    if (!url || handledUrl.current === url) return;
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return;
    }
    const code = parsed.searchParams.get("code");
    const type = parsed.searchParams.get("type");
    const hash = new URLSearchParams(parsed.hash.slice(1));
    if (!code && !(hash.get("access_token") && hash.get("refresh_token"))) {
      return;
    }
    handledUrl.current = url;
    const cleanWebUrl = () => {
      if (Platform.OS === "web" && typeof window !== "undefined") {
        window.history.replaceState({}, "", "/auth");
      }
    };
    if (code) {
      a.run(async () => {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        cleanWebUrl();
        if (error) {
          if (/flow state|code verifier|expired|already/i.test(error.message)) {
            setMode("login");
            setNotice(
              "Email đã được xác minh (phiên tự động đăng nhập từ liên kết đã hết hạn). Bạn hãy đăng nhập bằng email và mật khẩu bên dưới.",
            );
            return;
          }
          throw error;
        }
        if (type === "recovery") {
          setMode("password");
          setNotice(
            "Đã xác thực liên kết khôi phục. Bạn có thể đặt mật khẩu mới bên dưới.",
          );
        } else {
          setNotice("Đã xác minh email và đăng nhập thành công.");
          await openSignedInHome();
        }
      });
    } else if (hash.get("access_token") && hash.get("refresh_token")) {
      a.run(async () => {
        const { error } = await supabase.auth.setSession({
          access_token: hash.get("access_token")!,
          refresh_token: hash.get("refresh_token")!,
        });
        cleanWebUrl();
        if (error) throw error;
        if (hash.get("type") === "recovery") {
          setMode("password");
          setNotice(
            "Đã xác thực liên kết khôi phục. Bạn có thể đặt mật khẩu mới bên dưới.",
          );
        } else {
          setNotice("Liên kết đã xác thực.");
          await openSignedInHome();
        }
      });
    }
  }, [url]);

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setMode("password");
    });
    return () => subscription.unsubscribe();
  }, []);

  async function submit() {
    setNotice("");
    if (mode === "login") {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        if (/email not confirmed/i.test(error.message)) {
          throw new Error(
            "Email chưa được xác minh. Vui lòng kiểm tra hộp thư (kể cả mục Thư rác / Spam).",
          );
        }
        throw error;
      }
      await openSignedInHome();
    } else if (mode === "signup") {
      if (!name.trim()) throw new Error("Nhập tên hiển thị");
      const { error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: redirect,
          data: { display_name: name.trim() },
        },
      });
      if (error) throw error;
      setNotice(
        "Đã gửi email xác minh. Vui lòng kiểm tra hộp thư (kể cả mục Thư rác / Spam) để xác thực tài khoản trước khi đăng nhập.",
      );
    } else if (mode === "reset") {
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        { redirectTo: redirect },
      );
      if (error) throw error;
      setNotice("Nếu email đã đăng ký, liên kết khôi phục sẽ được gửi.");
    } else {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setNotice("Đã đổi mật khẩu.");
    }
  }

  async function resendVerification() {
    if (!email.trim()) throw new Error("Nhập email trước khi gửi lại.");
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: email.trim(),
      options: { emailRedirectTo: redirect },
    });
    if (error) throw error;
    setNotice(
      "Đã gửi lại email xác minh. Vui lòng kiểm tra hộp thư (kể cả mục Thư rác / Spam).",
    );
  }

  return (
    <Page
      title={tr(
        "Chào bạn, cùng tìm lại đồ nhé.",
        "Welcome, let’s reconnect lost items.",
      )}
      subtitle={tr(
        "Đăng nhập để tìm đồ, gửi yêu cầu và theo dõi giao trả.",
        "Sign in to search reports, submit claims, and coordinate handovers.",
      )}
      narrow
    >
      <FadeInView duration={300}>
        <Card>
          <Chips
            value={mode}
            onChange={(m) => {
              setMode(m);
              setNotice("");
            }}
            options={{
              login: tr("Đăng nhập", "Sign in"),
              signup: tr("Tạo tài khoản", "Sign up"),
              reset: tr("Quên mật khẩu", "Reset password"),
              ...(mode === "password"
                ? { password: tr("Đổi mật khẩu", "New password") }
                : {}),
            }}
          />
          {mode !== "password" && (
            <Field
              label="Email"
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              textContentType="emailAddress"
              placeholder={tr("ban@example.com", "you@example.com")}
              value={email}
              onChangeText={setEmail}
            />
          )}
          {mode === "signup" && (
            <View style={{ gap: space.xs }}>
              <Field
                label={tr("Tên hiển thị", "Display name")}
                maxLength={80}
                value={name}
                onChangeText={setName}
              />
              <Text style={s.muted}>
                {tr(
                  "Tên này xuất hiện trên tin bạn đăng. Đừng dùng email hay số điện thoại.",
                  "This name appears on your posts. Leave out your email or phone number.",
                )}
              </Text>
            </View>
          )}
          {mode !== "reset" && (
            <Field
              label={tr(
                "Mật khẩu (ít nhất 8 ký tự)",
                "Password (at least 8 characters)",
              )}
              value={password}
              onChangeText={setPassword}
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              textContentType={mode === "login" ? "password" : "newPassword"}
              secureTextEntry
            />
          )}
          <ErrorText error={a.error} />
          {Boolean(notice) && (
            <View
              style={{
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.line,
                borderRadius: 7,
                padding: 14,
                gap: 10,
              }}
            >
              <Text style={[s.text, { color: colors.ink }]}>{notice}</Text>
              {mode === "signup" && Boolean(email.trim()) && (
                <Button
                  title={tr(
                    "Gửi lại email xác minh",
                    "Resend verification email",
                  )}
                  secondary
                  disabled={a.busy}
                  onPress={() => a.run(resendVerification)}
                />
              )}
            </View>
          )}
          <View style={{ gap: 12 }}>
            <Button
              disabled={a.busy}
              loading={a.busy}
              fullWidth
              title={
                a.busy
                  ? tr("Đang xử lý…", "Processing…")
                  : {
                      login: tr("Đăng nhập", "Sign in"),
                      signup: tr("Đăng ký", "Create account"),
                      reset: tr("Gửi liên kết", "Send reset link"),
                      password: tr("Lưu mật khẩu", "Save password"),
                    }[mode] || tr("Tiếp tục", "Continue")
              }
              onPress={() => a.run(submit)}
            />
            <Button
              title={tr("Về trang chủ", "Back to Home")}
              icon="arrowLeft"
              fullWidth
              secondary
              onPress={() => router.replace("/")}
            />
          </View>
        </Card>
      </FadeInView>
    </Page>
  );
}
