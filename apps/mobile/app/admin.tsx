import { useCallback, useState } from "react";
import { Platform, Text, View } from "react-native";
import { Link, useFocusEffect } from "expo-router";
import {
  CaseRecord,
  SanctionReview,
  type Sanction,
} from "../src/Accountability";
import { supabase, unwrap, rpc } from "../src/client";
import {
  Button,
  Card,
  ErrorText,
  Field,
  Gate,
  Page,
  useAction,
  useI18n,
  useStyles,
} from "../src/ui";
type Abuse = {
  id: string;
  report_id: string;
  claim_id: string | null;
  reason: string;
  resolved: boolean;
};
type Profile = { id: string; display_name: string; suspended: boolean };
type Post = { id: string; title: string; hidden: boolean };
type Audit = {
  id: number;
  action: string;
  note: string;
  target: string;
  created_at: string;
};
export default function Admin() {
  const styles = useStyles();
  const { tr } = useI18n();
  return (
    <Page title={tr("Quản trị LostLink", "LostLink Admin")}>
      <Gate>
        {Platform.OS === "web" ? (
          <Panel />
        ) : (
          <Text style={styles.text}>
            {tr(
              "Vui lòng mở trang quản trị bằng bản Web.",
              "Please open the admin console on Web.",
            )}
          </Text>
        )}
      </Gate>
    </Page>
  );
}
function Panel() {
  const styles = useStyles();
  const { tr, dateLocale } = useI18n();
  const [allowed, setAllowed] = useState(false),
    [abuse, setAbuse] = useState<Abuse[]>([]),
    [users, setUsers] = useState<Profile[]>([]),
    [posts, setPosts] = useState<Post[]>([]),
    [audits, setAudits] = useState<Audit[]>([]),
    [sanctions, setSanctions] = useState<Sanction[]>([]),
    [note, setNote] = useState("");
  const a = useAction();
  async function load() {
    if (!(await rpc<boolean>("is_admin")))
      throw new Error("Tài khoản của bạn không có quyền quản trị");
    setAllowed(true);
    setAbuse(
      unwrap(
        await supabase
          .from("abuse_reports")
          .select("*")
          .eq("resolved", false)
          .order("created_at", { ascending: false }),
      ),
    );
    setUsers(unwrap(await supabase.from("profiles").select("*").limit(200)));
    setPosts(
      unwrap(
        await supabase
          .from("reports")
          .select("id,title,hidden")
          .order("created_at", { ascending: false })
          .limit(100),
      ),
    );
    setSanctions(
      unwrap(
        await supabase
          .from("account_sanctions")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(100),
      ),
    );
    setAudits(
      unwrap(
        await supabase
          .from("audit_log")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(50),
      ),
    );
  }
  useFocusEffect(
    useCallback(() => {
      a.run(load);
    }, []),
  );
  async function act(action: string, target: string) {
    await rpc("admin_action", {
      p_action: action,
      p_target: target,
      p_note: note,
    });
    await load();
  }
  return (
    <>
      <ErrorText error={a.error} />
      {allowed && (
        <>
          <Card>
            <Text accessibilityRole="header" style={styles.h2}>
              {tr("Lý do thao tác", "Action Reason")}
            </Text>
            <Field
              label={tr(
                "Ghi chú quản trị (được ghi nhật ký)",
                "Admin note (recorded in audit log)",
              )}
              value={note}
              onChangeText={setNote}
              multiline
            />
            <Button
              title={tr("Làm mới bảng quản trị", "Refresh admin console")}
              secondary
              disabled={a.busy}
              onPress={() => a.run(load)}
            />
          </Card>
          <Text accessibilityRole="header" style={styles.h2}>
            {tr("Báo cáo và tranh chấp", "Reports & Disputes")}
          </Text>
          {!abuse.length && (
            <Text style={styles.muted}>
              {tr("Không có báo cáo đang chờ.", "No pending reports.")}
            </Text>
          )}
          {abuse.map((x) => (
            <Card key={x.id}>
              <Text style={styles.text}>{x.reason}</Text>
              <Link
                href={{ pathname: "/report/[id]", params: { id: x.report_id } }}
                style={styles.text}
              >
                Xem tin liên quan →
              </Link>
              <View>
                {x.claim_id ? (
                  <CaseRecord caseId={x.id} admin onChanged={load} />
                ) : (
                  <Button
                    title="Đã xử lý báo cáo"
                    disabled={a.busy || note.trim().length < 5}
                    onPress={() => a.run(() => act("resolve_abuse", x.id))}
                  />
                )}
              </View>
            </Card>
          ))}
          <Text accessibilityRole="header" style={styles.h2}>
            Tin đăng
          </Text>
          {posts.map((p) => (
            <Card key={p.id}>
              <Link
                href={{ pathname: "/report/[id]", params: { id: p.id } }}
                style={styles.text}
              >
                {p.title}
              </Link>
              <Button
                title={p.hidden ? "Hiện lại tin" : "Ẩn tin"}
                secondary
                disabled={a.busy || note.trim().length < 5}
                onPress={() =>
                  a.run(() => act(p.hidden ? "unhide" : "hide", p.id))
                }
              />
            </Card>
          ))}
          <Text accessibilityRole="header" style={styles.h2}>
            Tài khoản
          </Text>
          {users.map((u) => (
            <Card key={u.id}>
              <Text style={styles.text}>
                {u.display_name} ·{" "}
                {u.suspended
                  ? "Khóa theo cơ chế cũ"
                  : "Xem trạng thái tại quyết định tài khoản"}
              </Text>
              {u.suspended && (
                <Button
                  title="Khôi phục khóa tài khoản cũ"
                  secondary
                  disabled={a.busy || note.trim().length < 5}
                  onPress={() => a.run(() => act("restore", u.id))}
                />
              )}
              <Text style={styles.muted}>
                Chế tài mới phải được ban hành từ hồ sơ báo cáo, có căn cứ và
                quyền khiếu nại.
              </Text>
            </Card>
          ))}
          <Text accessibilityRole="header" style={styles.h2}>
            Quyết định và khiếu nại tài khoản
          </Text>
          {sanctions.map((s) => (
            <SanctionReview key={s.id} sanction={s} onChanged={load} />
          ))}
          <Text accessibilityRole="header" style={styles.h2}>
            Nhật ký quản trị
          </Text>
          {audits.map((x) => (
            <Card key={x.id}>
              <Text style={styles.text}>
                {x.action} · {x.note}
              </Text>
              <Text style={styles.muted}>
                {x.target} · {new Date(x.created_at).toLocaleString(dateLocale)}
              </Text>
            </Card>
          ))}
        </>
      )}
    </>
  );
}
