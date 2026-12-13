import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Text, View } from "react-native";
import { Link, useFocusEffect } from "expo-router";
import { CaseRecord, SanctionReview, type Sanction } from "./Accountability";
import { rpc, states, supabase, unwrap, type Report } from "./client";
import { useSession } from "./session";
import {
  Button,
  Card,
  Chips,
  ErrorText,
  Field,
  StatusBadge,
  useAction,
  useI18n,
  useStyles,
} from "./ui";

type Post = Pick<
  Report,
  | "id"
  | "title"
  | "description"
  | "area"
  | "kind"
  | "status"
  | "hidden"
  | "owner_id"
>;
type Abuse = {
  id: string;
  report_id: string;
  claim_id: string | null;
  creator_id: string;
  reason: string;
  created_at: string;
  decision_reason: string | null;
  report: Post | null;
};
type Profile = { id: string; display_name: string; suspended: boolean };
type Decision = Sanction & { user: { display_name: string } | null };
type Audit = {
  id: number;
  actor_id: string;
  actor: { display_name: string } | null;
  action: string;
  note: string;
  target: string;
  created_at: string;
};
type Action =
  "hide" | "unhide" | "restore" | "resolve_abuse" | "resolve_abuse_hide";

const labels: Record<Action, string> = {
  hide: "Ẩn tin",
  unhide: "Hiện lại tin",
  restore: "Khôi phục khóa tài khoản cũ",
  resolve_abuse: "Đóng báo cáo, giữ nguyên tin",
  resolve_abuse_hide: "Ẩn tin và đóng báo cáo",
};
const auditLabels: Record<string, string> = {
  ...labels,
  review_case: "Ra quyết định tranh chấp",
  appeal_sanction: "Gửi khiếu nại",
  revoke_sanction: "Thu hồi chế tài",
  uphold_sanction: "Giữ nguyên chế tài",
};
const sections = {
  queue: "Việc cần xử lý",
  posts: "Tin đăng",
  sanctions: "Chế tài và khiếu nại",
  accounts: "Tài khoản",
  audit: "Nhật ký",
} as const;
type Section = keyof typeof sections;
type PageLoader<T> = (offset: number, end: number) => Promise<T[]>;
const pageSize = 15;
const postFields = "id,title,description,area,kind,status,hidden,owner_id";
const literalPattern = (term: string) =>
  `%${term.replace(/\*/g, "%").replace(/[\\%_]/g, "\\$&")}%`;

export function AdminWorkspace() {
  const styles = useStyles();
  const [access, setAccess] = useState<
    "checking" | "allowed" | "denied" | "error"
  >("checking");

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void rpc<boolean>("is_admin")
        .then((allowed) => {
          if (active) setAccess(allowed ? "allowed" : "denied");
        })
        .catch(() => {
          if (active) setAccess("error");
        });
      return () => {
        active = false;
      };
    }, []),
  );

  if (access === "checking")
    return (
      <Text accessibilityRole="status" style={styles.muted}>
        Đang kiểm tra quyền quản trị…
      </Text>
    );
  if (access === "denied")
    return <ErrorText error="Tài khoản của bạn không có quyền quản trị" />;
  if (access === "error")
    return (
      <Card>
        <ErrorText error="Chưa kiểm tra được quyền quản trị." />
        <Button
          title="Thử lại"
          secondary
          onPress={() => {
            setAccess("checking");
            void rpc<boolean>("is_admin")
              .then((allowed) => setAccess(allowed ? "allowed" : "denied"))
              .catch(() => setAccess("error"));
          }}
        />
      </Card>
    );
  return <Workspace />;
}

function Workspace() {
  const styles = useStyles();
  const [section, setSection] = useState<Section>("queue");
  const [version, setVersion] = useState(0);
  const [notice, setNotice] = useState("");
  async function refresh() {
    setVersion((v) => v + 1);
  }
  async function changed(message: string) {
    setNotice(message);
    await refresh();
  }

  return (
    <>
      <Card>
        <Text style={styles.muted}>
          Kiểm duyệt tin đăng, xét tranh chấp bàn giao và xử lý khiếu nại.
        </Text>
        <Chips
          value={section}
          options={sections}
          onChange={(value) => setSection(value as Section)}
        />
        <View style={styles.row}>
          <Button
            title="Làm mới bảng quản trị"
            icon="refresh"
            secondary
            onPress={() => {
              void refresh();
            }}
          />
        </View>
      </Card>
      {!!notice && (
        <Text accessibilityRole="status" style={styles.text}>
          {notice}
        </Text>
      )}
      {section === "queue" && <Queue version={version} onChanged={changed} />}
      {section === "posts" && <Posts version={version} onChanged={changed} />}
      {section === "sanctions" && (
        <Decisions version={version} refresh={refresh} />
      )}
      {section === "accounts" && (
        <Accounts version={version} onChanged={changed} />
      )}
      {section === "audit" && <History version={version} />}
    </>
  );
}

function List<T extends { id: string | number }>({
  load,
  version,
  empty,
  render,
}: {
  load: PageLoader<T>;
  version: number;
  empty: string;
  render: (row: T) => ReactNode;
}) {
  const styles = useStyles();
  const [page, setPage] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    rows: T[];
    error: string;
    request: string;
  } | null>(null);
  const request = `${version}:${page}:${attempt}`;
  const busy = result?.request !== request;
  useEffect(() => {
    let active = true;
    const offset = page * pageSize;
    void load(offset, offset + pageSize)
      .then((rows) => {
        if (active) setResult({ rows, error: "", request });
      })
      .catch(() => {
        if (active)
          setResult({
            rows: [],
            error: "Chưa tải được dữ liệu quản trị.",
            request,
          });
      });
    return () => {
      active = false;
    };
  }, [load, page, request]);

  return (
    <View style={{ gap: 12 }}>
      {busy && (
        <Text accessibilityRole="status" style={styles.muted}>
          Đang tải…
        </Text>
      )}
      {!busy && Boolean(result.error) && (
        <>
          <ErrorText error={result.error} />
          <Button
            title="Thử tải lại"
            secondary
            onPress={() => setAttempt((n) => n + 1)}
          />
        </>
      )}
      {!busy && !result.error && !result.rows.length && (
        <Text style={styles.muted}>{empty}</Text>
      )}
      {result?.rows.slice(0, pageSize).map((row) => (
        <View key={row.id}>{render(row)}</View>
      ))}
      {(page > 0 || (result?.rows.length ?? 0) > pageSize) && (
        <View style={styles.row}>
          <Button
            title="Trang trước"
            secondary
            disabled={busy || page === 0}
            onPress={() => setPage((n) => n - 1)}
          />
          <Text style={styles.muted}>Trang {page + 1}</Text>
          <Button
            title="Trang sau"
            secondary
            disabled={busy || (result?.rows.length ?? 0) <= pageSize}
            onPress={() => setPage((n) => n + 1)}
          />
        </View>
      )}
    </View>
  );
}

type Changed = (message: string) => Promise<void>;
type ListSection = { version: number; onChanged: Changed };

function Queue({ version, onChanged }: ListSection) {
  const styles = useStyles();
  const [kind, setKind] = useState("disputes");
  const [status, setStatus] = useState("pending");
  const closed = status === "closed";
  const loadPosts = useCallback<PageLoader<Abuse>>(
    (start, end) => loadCases(false, closed, start, end),
    [closed],
  );
  const loadDisputes = useCallback<PageLoader<Abuse>>(
    (start, end) => loadCases(true, closed, start, end),
    [closed],
  );
  return (
    <>
      <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
        Việc cần xử lý
      </Text>
      <Chips
        value={kind}
        options={{
          disputes: "Tranh chấp bàn giao",
          complaints: "Tin bị báo cáo",
        }}
        onChange={setKind}
      />
      <Chips
        value={status}
        options={{ pending: "Đang chờ xử lý", closed: "Đã xử lý" }}
        onChange={setStatus}
      />
      {kind === "disputes" ? (
        <List
          key={`disputes-${status}`}
          load={loadDisputes}
          version={version}
          empty={
            closed
              ? "Chưa có tranh chấp đã xử lý."
              : "Không có tranh chấp đang chờ."
          }
          render={(row) => (
            <View style={{ gap: 8 }}>
              <Card>
                <Text style={styles.label}>
                  {row.report?.title ?? "Tin liên quan"}
                </Text>
                <Text style={styles.text}>{row.reason}</Text>
              </Card>
              <CaseRecord
                caseId={row.id}
                admin
                onChanged={() => onChanged("Đã lưu quyết định tranh chấp.")}
              />
            </View>
          )}
        />
      ) : (
        <List
          key={`complaints-${status}`}
          load={loadPosts}
          version={version}
          empty={
            closed
              ? "Chưa có báo cáo tin đã xử lý."
              : "Không có tin bị báo cáo đang chờ."
          }
          render={(row) => (
            <Complaint row={row} closed={closed} onChanged={onChanged} />
          )}
        />
      )}
    </>
  );
}

async function loadCases(
  dispute: boolean,
  closed: boolean,
  start: number,
  end: number,
) {
  const query = supabase
    .from("abuse_reports")
    .select(
      `id,report_id,claim_id,creator_id,reason,created_at,decision_reason,report:reports(${postFields})`,
    )
    .eq("resolved", closed);
  return unwrap(
    await (
      dispute ? query.not("claim_id", "is", null) : query.is("claim_id", null)
    )
      .order("created_at", { ascending: !closed })
      .order("id")
      .range(start, end)
      .returns<Abuse[]>(),
  );
}

function PostDetails({ post }: { post: Post }) {
  const styles = useStyles();
  return (
    <>
      <View style={styles.row}>
        <StatusBadge label={post.kind === "LOST" ? "Báo mất" : "Nhặt được"} />
        <StatusBadge
          label={post.hidden ? "Đã ẩn" : "Không bị ẩn"}
          tone={post.hidden ? "amber" : "neutral"}
        />
        <Text style={styles.muted}>
          {states[post.status]} · {post.area}
        </Text>
      </View>
      <Text style={styles.h2}>{post.title}</Text>
      <Text style={styles.text}>{post.description}</Text>
      <Link
        href={{ pathname: "/report/[id]", params: { id: post.id } }}
        style={styles.text}
      >
        Xem tin liên quan →
      </Link>
    </>
  );
}

function Complaint({
  row,
  closed,
  onChanged,
}: {
  row: Abuse;
  closed: boolean;
  onChanged: Changed;
}) {
  const styles = useStyles();
  const { session } = useSession();
  const { dateLocale } = useI18n();
  const conflict =
    row.creator_id === session?.user.id ||
    row.report?.owner_id === session?.user.id;
  return (
    <Card>
      {row.report && <PostDetails post={row.report} />}
      <Text style={styles.label}>Nội dung báo cáo</Text>
      <Text style={styles.text}>{row.reason}</Text>
      <Text style={styles.muted}>
        {new Date(row.created_at).toLocaleString(dateLocale)}
      </Text>
      {closed ? (
        <Text style={styles.text}>
          Lý do xử lý: {row.decision_reason || "Chưa có ghi chú."}
        </Text>
      ) : conflict ? (
        <Text style={styles.muted}>
          Cần quản trị viên khác xử lý vì tài khoản của bạn có liên quan.
        </Text>
      ) : (
        <ModerationAction
          target={row.id}
          name={row.report?.title ?? "Tin bị báo cáo"}
          actions={
            row.report && !row.report.hidden
              ? ["resolve_abuse", "resolve_abuse_hide"]
              : ["resolve_abuse"]
          }
          onChanged={onChanged}
        />
      )}
    </Card>
  );
}

function ModerationAction({
  target,
  name,
  actions,
  onChanged,
}: {
  target: string;
  name: string;
  actions: Action[];
  onChanged: Changed;
}) {
  const styles = useStyles();
  const [choice, setChoice] = useState<Action | null>(null);
  const [note, setNote] = useState("");
  const a = useAction();
  return (
    <>
      <View style={styles.row}>
        {actions.map((action) => (
          <Button
            key={action}
            title={labels[action]}
            secondary
            disabled={a.busy}
            onPress={() => {
              setChoice(action);
              setNote("");
              a.setError("");
            }}
          />
        ))}
      </View>
      {choice && actions.includes(choice) && (
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>
            {labels[choice]}: {name}
          </Text>
          <Field
            label="Lý do xử lý"
            hint="Ghi ít nhất 5 ký tự. Lý do được lưu trong nhật ký."
            value={note}
            onChangeText={setNote}
            editable={!a.busy}
            multiline
            maxLength={2000}
          />
          <ErrorText error={a.error} />
          <View style={styles.row}>
            <Button
              title="Xác nhận thao tác"
              loading={a.busy}
              disabled={note.trim().length < 5}
              onPress={() =>
                a.run(async () => {
                  await rpc("admin_action", {
                    p_action: choice,
                    p_target: target,
                    p_note: note,
                  });
                  setChoice(null);
                  setNote("");
                  await onChanged(`Đã lưu thao tác với “${name}”.`);
                })
              }
            />
            <Button
              title="Hủy thao tác"
              secondary
              disabled={a.busy}
              onPress={() => setChoice(null)}
            />
          </View>
        </View>
      )}
    </>
  );
}

function Search({
  label,
  placeholder,
  onSearch,
}: {
  label: string;
  placeholder: string;
  onSearch: (term: string) => void;
}) {
  const styles = useStyles();
  const [draft, setDraft] = useState("");
  const search = () => onSearch(draft.trim());
  return (
    <>
      <Field
        label={label}
        placeholder={placeholder}
        value={draft}
        onChangeText={setDraft}
        onSubmitEditing={search}
        returnKeyType="search"
        maxLength={120}
      />
      <View style={styles.row}>
        <Button title="Tìm kiếm" icon="search" onPress={search} />
        {!!draft && (
          <Button
            title="Xóa tìm kiếm"
            secondary
            onPress={() => {
              setDraft("");
              onSearch("");
            }}
          />
        )}
      </View>
    </>
  );
}

function Posts({ version, onChanged }: ListSection) {
  const styles = useStyles();
  const [term, setTerm] = useState("");
  const [visibility, setVisibility] = useState("all");
  const load = useCallback<PageLoader<Post>>(
    async (start, end) => {
      const query = supabase.from("reports").select(postFields);
      if (term) query.ilike("title", literalPattern(term));
      if (visibility !== "all") query.eq("hidden", visibility === "hidden");
      return unwrap(
        await query
          .order("created_at", { ascending: false })
          .order("id")
          .range(start, end)
          .returns<Post[]>(),
      );
    },
    [term, visibility],
  );
  return (
    <>
      <Card>
        <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
          Kiểm duyệt tin đăng
        </Text>
        <Search
          label="Tên tin đăng"
          placeholder="Ví dụ: ví màu nâu"
          onSearch={setTerm}
        />
        <Chips
          value={visibility}
          options={{
            all: "Tất cả tin",
            visible: "Không bị ẩn",
            hidden: "Đã ẩn",
          }}
          onChange={setVisibility}
        />
      </Card>
      <List
        key={JSON.stringify([term, visibility])}
        load={load}
        version={version}
        empty="Không tìm thấy tin. Thử đổi từ khóa hoặc bộ lọc."
        render={(post) => (
          <Card>
            <PostDetails post={post} />
            <ModerationAction
              key={String(post.hidden)}
              target={post.id}
              name={post.title}
              actions={[post.hidden ? "unhide" : "hide"]}
              onChanged={onChanged}
            />
          </Card>
        )}
      />
    </>
  );
}

function Decisions({
  version,
  refresh,
}: {
  version: number;
  refresh: () => Promise<void>;
}) {
  const styles = useStyles();
  const [filter, setFilter] = useState("all");
  const load = useCallback<PageLoader<Decision>>(
    async (start, end) => {
      const query = supabase
        .from("account_sanctions")
        .select(
          "id,case_id,user_id,action,reason,expires_at,revoked_at,appeal,appeal_status,appeal_response,user:profiles!account_sanctions_user_id_fkey(display_name)",
        );
      if (filter === "pending") query.eq("appeal_status", "pending");
      return unwrap(
        await query
          .order("created_at", { ascending: false })
          .order("id")
          .range(start, end)
          .returns<Decision[]>(),
      );
    },
    [filter],
  );
  return (
    <>
      <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
        Quyết định và khiếu nại tài khoản
      </Text>
      <Chips
        value={filter}
        options={{ all: "Tất cả quyết định", pending: "Khiếu nại chờ xét" }}
        onChange={setFilter}
      />
      <List
        key={filter}
        load={load}
        version={version}
        empty={
          filter === "pending"
            ? "Không có khiếu nại đang chờ xét."
            : "Chưa có quyết định xử lý tài khoản."
        }
        render={(row) => (
          <SanctionReview
            sanction={row}
            accountName={row.user?.display_name || row.user_id}
            onChanged={refresh}
          />
        )}
      />
    </>
  );
}

function Accounts({ version, onChanged }: ListSection) {
  const styles = useStyles();
  const [term, setTerm] = useState("");
  const [filter, setFilter] = useState("all");
  const load = useCallback<PageLoader<Profile>>(
    async (start, end) => {
      const query = supabase
        .from("profiles")
        .select("id,display_name,suspended");
      if (term) query.ilike("display_name", literalPattern(term));
      if (filter === "legacy") query.eq("suspended", true);
      return unwrap(
        await query
          .order("display_name")
          .order("id")
          .range(start, end)
          .returns<Profile[]>(),
      );
    },
    [term, filter],
  );
  return (
    <>
      <Card>
        <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
          Tài khoản người dùng
        </Text>
        <Text style={styles.muted}>
          Chế tài mới được ban hành từ hồ sơ tranh chấp. Xem hiệu lực và khiếu
          nại tại mục Chế tài và khiếu nại.
        </Text>
        <Search
          label="Tên tài khoản"
          placeholder="Nhập tên hiển thị"
          onSearch={setTerm}
        />
        <Chips
          value={filter}
          options={{ all: "Tất cả", legacy: "Khóa theo cơ chế cũ" }}
          onChange={setFilter}
        />
      </Card>
      <List
        key={JSON.stringify([term, filter])}
        load={load}
        version={version}
        empty="Không tìm thấy tài khoản. Thử đổi từ khóa hoặc bộ lọc."
        render={(user) => (
          <Card>
            <Text style={styles.h2}>{user.display_name}</Text>
            <Text style={styles.muted}>{user.id}</Text>
            {user.suspended && (
              <ModerationAction
                target={user.id}
                name={user.display_name}
                actions={["restore"]}
                onChanged={onChanged}
              />
            )}
          </Card>
        )}
      />
    </>
  );
}

const loadHistory: PageLoader<Audit> = async (start, end) =>
  unwrap(
    await supabase
      .from("audit_log")
      .select(
        "id,actor_id,action,target,note,created_at,actor:profiles!audit_log_actor_id_fkey(display_name)",
      )
      .order("id", { ascending: false })
      .range(start, end)
      .returns<Audit[]>(),
  );

function History({ version }: { version: number }) {
  const styles = useStyles();
  const { dateLocale } = useI18n();
  return (
    <>
      <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
        Nhật ký quản trị
      </Text>
      <List
        load={loadHistory}
        version={version}
        empty="Chưa có thao tác được ghi lại."
        render={(row) => (
          <Card>
            <Text style={styles.h2}>
              {auditLabels[row.action] ?? row.action}
            </Text>
            <Text style={styles.text}>{row.note}</Text>
            <Text style={styles.muted}>
              {row.actor?.display_name ?? row.actor_id} ·{" "}
              {new Date(row.created_at).toLocaleString(dateLocale)}
            </Text>
            <Text style={styles.muted}>Hồ sơ: {row.target}</Text>
          </Card>
        )}
      />
    </>
  );
}
