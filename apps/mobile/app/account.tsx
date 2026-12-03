import { useCallback, useState } from "react";
import { Platform, Text } from "react-native";
import { Link, router, useFocusEffect } from "expo-router";
import { rpc, supabase } from "../src/client";
import {
  AccountAccountability,
  type AccountSummary,
} from "../src/Accountability";
import { useSession } from "../src/session";
import {
  Button,
  Card,
  ErrorText,
  Field,
  Gate,
  Page,
  styles,
  useAction,
} from "../src/ui";
export default function Account() {
  return (
    <Page
      title="Tài khoản"
      subtitle="Quản lý thông tin đăng nhập và bảo mật tài khoản."
      narrow
    >
      <Gate>
        <Details />
      </Gate>
    </Page>
  );
}
function Details() {
  const { session } = useSession();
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
  return (
    <>
      <Card>
        <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
          {account?.displayName || "Tài khoản LostLink"}
        </Text>
        <Text style={styles.text}>{session?.user.email}</Text>
        {account && (
          <Text style={styles.muted}>
            Vai trò: {account.isAdmin ? "Quản trị viên" : "Người dùng"}
          </Text>
        )}
        <ErrorText error={accountError} />
        <Text style={styles.muted}>
          Email:{" "}
          {session?.user.email_confirmed_at ? "Đã xác thực" : "Chưa xác thực"}
        </Text>
        <Field
          label="Mật khẩu mới (ít nhất 8 ký tự)"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
        />
        <Button
          title="Đổi mật khẩu"
          secondary
          disabled={a.busy || password.length < 8}
          onPress={() =>
            a.run(async () => {
              const { error } = await supabase.auth.updateUser({ password });
              if (error) throw error;
              setNotice("Đã đổi mật khẩu.");
              setPassword("");
            })
          }
        />
        {Boolean(notice) && <Text style={styles.text}>{notice}</Text>}
        {Platform.OS === "web" && account?.isAdmin && (
          <Link href="/admin" style={styles.text}>
            Quản trị →
          </Link>
        )}
        <ErrorText error={a.error} />
        <Button
          title="Đăng xuất"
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
      <AccountAccountability />
    </>
  );
}
