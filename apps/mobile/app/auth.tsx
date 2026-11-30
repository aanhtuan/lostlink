import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import * as Linking from "expo-linking";
import { router } from "expo-router";
import { supabase } from "../src/client";
import {
  Button,
  Card,
  Chips,
  ErrorText,
  Field,
  Page,
  styles,
  useAction,
} from "../src/ui";
export default function Auth() {
  const [mode, setMode] = useState("login"),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [name, setName] = useState(""),
    [notice, setNotice] = useState("");
  const a = useAction();
  const url = Linking.useURL();
  const redirect = Linking.createURL("/auth");
  useEffect(() => {
    if (!url) return;
    const parsed = new URL(url);
    const code = parsed.searchParams.get("code");
    const hash = new URLSearchParams(parsed.hash.slice(1));
    if (code) {
      a.run(async () => {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) throw error;
        setMode("password");
        setNotice(
          "Đã xác thực liên kết. Bạn có thể đổi mật khẩu hoặc về trang chủ.",
        );
      });
    } else if (hash.get("access_token") && hash.get("refresh_token")) {
      a.run(async () => {
        const { error } = await supabase.auth.setSession({
          access_token: hash.get("access_token")!,
          refresh_token: hash.get("refresh_token")!,
        });
        if (error) throw error;
        setMode(hash.get("type") === "recovery" ? "password" : "login");
        setNotice("Liên kết đã xác thực.");
      });
    }
    // This effect handles one auth link; rerenders must not exchange a used code again.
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
      if (error) throw error;
      router.replace("/");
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
      setNotice("Kiểm tra email để xác thực tài khoản trước khi đăng nhập.");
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
  return (
    <Page
      title="Chào bạn, cùng tìm lại đồ nhé."
      subtitle="Đăng nhập để tìm đồ, gửi yêu cầu và theo dõi giao trả."
      narrow
    >
      <Card>
        <Chips
          value={mode}
          onChange={(m) => {
            setMode(m);
            setNotice("");
          }}
          options={{
            login: "Đăng nhập",
            signup: "Tạo tài khoản",
            reset: "Quên mật khẩu",
            ...(mode === "password" ? { password: "Đổi mật khẩu" } : {}),
          }}
        />
        {mode !== "password" && (
          <Field
            label="Email"
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            textContentType="emailAddress"
            placeholder="ban@example.com"
            value={email}
            onChangeText={setEmail}
          />
        )}
        {mode === "signup" && (
          <Field
            label="Tên hiển thị"
            maxLength={80}
            value={name}
            onChangeText={setName}
          />
        )}
        {mode !== "reset" && (
          <Field
            label="Mật khẩu (ít nhất 8 ký tự)"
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
        {Boolean(notice) && <Text style={styles.text}>{notice}</Text>}
        <View style={{ gap: 12 }}>
          <Button
            disabled={a.busy}
            loading={a.busy}
            fullWidth
            title={
              a.busy
                ? "Đang xử lý…"
                : {
                    login: "Đăng nhập",
                    signup: "Đăng ký",
                    reset: "Gửi liên kết",
                    password: "Lưu mật khẩu",
                  }[mode] || "Tiếp tục"
            }
            onPress={() => a.run(submit)}
          />
          <Button
            title="Về trang chủ"
            icon="arrowLeft"
            fullWidth
            secondary
            onPress={() => router.replace("/")}
          />
        </View>
      </Card>
    </Page>
  );
}
