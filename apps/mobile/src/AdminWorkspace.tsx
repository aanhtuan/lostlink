import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Text, View, useWindowDimensions } from "react-native";
import { Link, useFocusEffect } from "expo-router";
import {
  AdminDashboard,
  type AdminSection,
  type QueueKind,
} from "./AdminDashboard";
import { AdminOverview, type OverviewMetric } from "./AdminOverview";
import { AdminAccountDetails } from "./AdminAccountDetails";
import { Icon } from "./icons";
import { font, radius, space, useTheme } from "./theme";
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
type Profile = {
  id: string;
  display_name: string;
  suspended: boolean;
  created_at: string;
  membership: { user_id: string } | null;
};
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
type PageLoader<T> = (offset: number, end: number) => Promise<T[]>;
const pageSize = 15;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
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
  const [section, setSection] = useState<AdminSection>("overview");
  const [queue, setQueue] = useState({
    kind: "all" as QueueKind,
    status: "pending",
  });
  const [appealFilter, setAppealFilter] = useState("all");
  const [decisionAccount, setDecisionAccount] = useState<Profile | null>(null);
  const [returnAccount, setReturnAccount] = useState<Profile | null>(null);
  const [version, setVersion] = useState(0);
  const [notice, setNotice] = useState("");
  const [selectedCase, setSelectedCase] = useState<Abuse | null>(null);
  async function refresh() {
    setVersion((v) => v + 1);
  }
  async function changed(message: string) {
    setNotice(message);
    await refresh();
  }

  return (
    <AdminDashboard
      section={section}
      onSelect={(next) => {
        setSelectedCase(null);
        setNotice("");
        if (next === "accounts" && section !== "accounts")
          setReturnAccount(null);
        if (next === "sanctions") {
          setDecisionAccount(null);
          setAppealFilter("all");
        }
        setSection(next);
      }}
      refresh={() => {
        setSelectedCase(null);
        void refresh();
      }}
    >
      {!!notice && (
        <Card style={{ padding: space.md }}>
          <Text accessibilityRole="status" style={styles.text}>
            {notice}
          </Text>
        </Card>
      )}
      {section === "overview" &&
        (selectedCase ? (
          <>
            <View style={{ alignItems: "flex-start" }}>
              <Button
                title="Về tổng quan"
                icon="arrowLeft"
                secondary
                onPress={() => setSelectedCase(null)}
              />
            </View>
            <QueueCase
              key={selectedCase.id}
              row={selectedCase}
              closed={false}
              onChanged={async (message) => {
                await changed(message);
                setSelectedCase(null);
              }}
            />
          </>
        ) : (
          <AdminOverview
            version={version}
            loadCounts={loadOverviewCount}
            loadCases={loadOverviewCases}
            loadActivity={loadOverviewActivity}
            onOpenCase={setSelectedCase}
            onOpenAudit={() => setSection("audit")}
            onOpenQueue={(metric) => {
              if (metric === "appeals") {
                setDecisionAccount(null);
                setAppealFilter("pending");
                setSection("sanctions");
              } else {
                setQueue({ kind: metric ?? "all", status: "pending" });
                setSection("queue");
              }
            }}
          />
        ))}
      {section === "queue" && (
        <Queue
          version={version}
          onChanged={changed}
          kind={queue.kind}
          status={queue.status}
          onChange={setQueue}
        />
      )}
      {section === "posts" && <Posts version={version} onChanged={changed} />}
      {section === "sanctions" && (
        <Decisions
          version={version}
          refresh={refresh}
          filter={appealFilter}
          onFilterChange={setAppealFilter}
          account={decisionAccount}
          onClearAccount={() => setDecisionAccount(null)}
          onReturnAccount={(account) => {
            setReturnAccount(account);
            setSection("accounts");
          }}
        />
      )}
      {section === "accounts" && (
        <Accounts
          version={version}
          onChanged={changed}
          initialAccount={returnAccount}
          onOpenDecisions={(account) => {
            setNotice("");
            setDecisionAccount(account);
            setAppealFilter("all");
            setSection("sanctions");
          }}
        />
      )}
      {section === "audit" && <History version={version} />}
    </AdminDashboard>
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
      {!busy &&
        result.rows
          .slice(0, pageSize)
          .map((row) => <View key={row.id}>{render(row)}</View>)}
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

function Queue({
  version,
  onChanged,
  kind,
  status,
  onChange,
}: ListSection & {
  kind: QueueKind;
  status: string;
  onChange: (filter: { kind: QueueKind; status: string }) => void;
}) {
  const styles = useStyles();
  const closed = status === "closed";
  const load = useCallback<PageLoader<Abuse>>(
    (start, end) => loadCases(kind, closed, start, end),
    [kind, closed],
  );
  return (
    <>
      <View style={{ gap: space.xs }}>
        <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
          Hàng đợi hồ sơ
        </Text>
        <Text style={styles.muted}>
          Xem tin bị báo cáo và tranh chấp bàn giao theo trạng thái.
        </Text>
      </View>
      <Card style={{ padding: space.lg, gap: space.sm }}>
        <Text style={styles.label}>Loại hồ sơ</Text>
        <Chips
          value={kind}
          options={{
            all: "Tất cả hồ sơ",
            disputes: "Tranh chấp bàn giao",
            complaints: "Tin bị báo cáo",
          }}
          onChange={(next) => onChange({ kind: next as QueueKind, status })}
        />
        <Text style={styles.label}>Trạng thái</Text>
        <Chips
          value={status}
          options={{ pending: "Đang chờ xử lý", closed: "Đã xử lý" }}
          onChange={(next) => onChange({ kind, status: next })}
        />
      </Card>
      <Text style={styles.muted}>
        {closed ? "Ngày tiếp nhận mới nhất trước" : "Hồ sơ chờ lâu nhất trước"}
      </Text>
      <List
        key={`${kind}-${status}`}
        load={load}
        version={version}
        empty={
          closed
            ? "Chưa có hồ sơ đã xử lý trong nhóm này."
            : "Không có hồ sơ đang chờ trong nhóm này."
        }
        render={(row) => (
          <QueueCase row={row} closed={closed} onChanged={onChanged} />
        )}
      />
    </>
  );
}

function QueueCase({
  row,
  closed,
  onChanged,
}: {
  row: Abuse;
  closed: boolean;
  onChanged: Changed;
}) {
  const { dateLocale } = useI18n();
  return row.claim_id === null ? (
    <Complaint row={row} closed={closed} onChanged={onChanged} />
  ) : (
    <CaseRecord
      caseId={row.id}
      admin
      summary={{
        title: row.report?.title ?? "Hồ sơ bàn giao",
        reason: row.reason,
        details: `Tranh chấp bàn giao · ${closed ? "Đã xử lý" : "Đang chờ"} · #${row.id.slice(0, 8).toUpperCase()} · ${new Date(row.created_at).toLocaleString(dateLocale)}`,
      }}
      onChanged={() => onChanged("Đã lưu quyết định tranh chấp.")}
    />
  );
}

async function loadOverviewCount(metric: OverviewMetric) {
  const pending = supabase
    .from("abuse_reports")
    .select("id", { count: "exact", head: true })
    .eq("resolved", false);
  const response = await (metric === "appeals"
    ? supabase
        .from("account_sanctions")
        .select("id", { count: "exact", head: true })
        .eq("appeal_status", "pending")
    : metric === "disputes"
      ? pending.not("claim_id", "is", null)
      : pending.is("claim_id", null));
  if (response.error || response.count === null)
    throw new Error("Không tải được số lượng");
  return response.count;
}

async function loadOverviewCases() {
  return loadCases("all", false, 0, 3);
}

async function loadCases(
  kind: QueueKind,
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
  if (kind === "disputes") query.not("claim_id", "is", null);
  else if (kind === "complaints") query.is("claim_id", null);
  return unwrap(
    await query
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
      <View style={styles.row}>
        <Text style={styles.muted}>
          Tin bị báo cáo · #{row.id.slice(0, 8).toUpperCase()}
        </Text>
        <StatusBadge
          label={closed ? "Đã xử lý" : "Đang chờ"}
          tone={closed ? "neutral" : "amber"}
          uppercase={false}
        />
      </View>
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
  initialTerm = "",
  onSearch,
}: {
  label: string;
  placeholder: string;
  initialTerm?: string;
  onSearch: (term: string) => void;
}) {
  const styles = useStyles();
  const [draft, setDraft] = useState(initialTerm);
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
  filter,
  onFilterChange,
  account,
  onClearAccount,
  onReturnAccount,
}: {
  version: number;
  refresh: () => Promise<void>;
  filter: string;
  onFilterChange: (value: string) => void;
  account: Profile | null;
  onClearAccount: () => void;
  onReturnAccount: (account: Profile) => void;
}) {
  const styles = useStyles();
  const accountId = account?.id;
  const load = useCallback<PageLoader<Decision>>(
    async (start, end) => {
      const query = supabase
        .from("account_sanctions")
        .select(
          "id,case_id,user_id,action,reason,expires_at,revoked_at,appeal,appeal_status,appeal_response,user:profiles!account_sanctions_user_id_fkey(display_name)",
        );
      if (filter === "pending") query.eq("appeal_status", "pending");
      if (accountId) query.eq("user_id", accountId);
      return unwrap(
        await query
          .order("created_at", { ascending: false })
          .order("id")
          .range(start, end)
          .returns<Decision[]>(),
      );
    },
    [filter, accountId],
  );
  return (
    <>
      <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
        Quyết định và khiếu nại tài khoản
      </Text>
      {account && (
        <Card style={{ padding: space.md }}>
          <Text style={styles.label}>Đang xem: {account.display_name}</Text>
          <View style={styles.row}>
            <Button
              title="Về hồ sơ tài khoản"
              icon="arrowLeft"
              minHeight={44}
              secondary
              onPress={() => onReturnAccount(account)}
            />
            <Button
              title="Bỏ lọc tài khoản"
              minHeight={44}
              secondary
              onPress={onClearAccount}
            />
          </View>
        </Card>
      )}
      <Chips
        value={filter}
        options={{ all: "Tất cả quyết định", pending: "Khiếu nại chờ xét" }}
        onChange={onFilterChange}
      />
      <List
        key={JSON.stringify([filter, accountId])}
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

function Accounts({
  version,
  onChanged,
  initialAccount,
  onOpenDecisions,
}: ListSection & {
  initialAccount: Profile | null;
  onOpenDecisions: (account: Profile) => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const { session } = useSession();
  const columns = width >= 1080;
  const initialTerm = initialAccount?.id ?? "";
  const [term, setTerm] = useState(initialTerm);
  const [role, setRole] = useState(
    initialAccount?.membership ? "admin" : "user",
  );
  const [legacyOnly, setLegacyOnly] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(
    initialAccount?.id ?? null,
  );
  const load = useCallback<PageLoader<Profile>>(
    async (start, end) => {
      const query = supabase
        .from("profiles")
        .select(
          "id,display_name,suspended,created_at,membership:admins(user_id)",
        );
      if (uuid.test(term)) query.eq("id", term.toLowerCase());
      else if (term) query.ilike("display_name", literalPattern(term));
      if (role === "user") query.is("membership", null);
      if (role === "admin") query.not("membership", "is", null);
      if (legacyOnly) query.eq("suspended", true);
      return unwrap(
        await query
          .order("display_name")
          .order("id")
          .range(start, end)
          .returns<Profile[]>(),
      );
    },
    [term, role, legacyOnly],
  );

  return (
    <>
      <View style={{ gap: space.xs }}>
        <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
          Quản lý tài khoản
        </Text>
        <Text style={styles.muted}>
          Tìm tài khoản để xem vai trò, chế tài gần đây và các khiếu nại liên
          quan.
        </Text>
      </View>
      <Card
        style={{
          padding: space.lg,
          gap: space.lg,
          flexDirection: columns ? "row" : "column",
        }}
      >
        <View
          style={{ flex: columns ? 1 : undefined, minWidth: 0, gap: space.sm }}
        >
          <Search
            label="Tên tài khoản"
            placeholder="Tên hiển thị hoặc mã tài khoản"
            initialTerm={initialTerm}
            onSearch={(value) => {
              setExpanded(null);
              setTerm(value);
            }}
          />
        </View>
        <View
          style={{ flex: columns ? 1 : undefined, minWidth: 0, gap: space.sm }}
        >
          <Text style={styles.label}>Vai trò</Text>
          <Chips
            value={role}
            options={{
              all: "Tất cả vai trò",
              user: "Người dùng",
              admin: "Quản trị viên",
            }}
            onChange={(value) => {
              setExpanded(null);
              setRole(value);
            }}
          />
          <Text style={styles.label}>Khóa tài khoản cũ</Text>
          <Chips
            value={legacyOnly ? "legacy" : "all"}
            options={{ all: "Mọi tài khoản", legacy: "Chỉ khóa cũ" }}
            onChange={(value) => {
              setExpanded(null);
              setLegacyOnly(value === "legacy");
            }}
          />
        </View>
      </Card>
      {columns && (
        <View
          style={{
            flexDirection: "row",
            paddingHorizontal: space.lg,
            gap: space.md,
          }}
        >
          <Text style={[styles.label, { flex: 2 }]}>Tên tài khoản</Text>
          <Text style={[styles.label, { flex: 1 }]}>Vai trò</Text>
          <Text style={[styles.label, { flex: 1 }]}>Khóa cũ</Text>
          <Text style={[styles.label, { flex: 1.45 }]}>Hồ sơ</Text>
        </View>
      )}
      <List
        key={JSON.stringify([term, role, legacyOnly])}
        load={load}
        version={version}
        empty="Không tìm thấy tài khoản. Thử đổi từ khóa hoặc bộ lọc."
        render={(user) => (
          <Card style={{ padding: space.lg, gap: space.md }}>
            <View
              style={{
                flexDirection: columns ? "row" : "column",
                alignItems: columns ? "center" : "stretch",
                gap: space.md,
              }}
            >
              <View
                style={{
                  flex: columns ? 2 : undefined,
                  minWidth: 0,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: space.md,
                }}
              >
                <View
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: radius.control,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: colors.avatarBg,
                  }}
                >
                  <Icon
                    name={user.membership ? "shield" : "user"}
                    color={colors.avatarInk}
                    size={17}
                  />
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={styles.label}>
                    {user.display_name}
                    {user.id === session?.user.id ? " (Bạn)" : ""}
                  </Text>
                  <Text style={[styles.muted, { fontFamily: font.mono }]}>
                    {user.id.slice(0, 8)}
                  </Text>
                </View>
              </View>
              <View style={{ flex: columns ? 1 : undefined }}>
                <StatusBadge
                  label={user.membership ? "Quản trị viên" : "Người dùng"}
                  tone={user.membership ? "primary" : "neutral"}
                  uppercase={false}
                />
              </View>
              <View style={{ flex: columns ? 1 : undefined }}>
                <Text style={styles.muted}>
                  {user.suspended ? "Đang khóa" : "Không khóa cũ"}
                </Text>
              </View>
              <View
                style={{
                  flex: columns ? 1.45 : undefined,
                  alignItems: "flex-start",
                  minWidth: 0,
                }}
              >
                <Button
                  title={expanded === user.id ? "Thu gọn hồ sơ" : "Xem hồ sơ"}
                  accessibilityLabel={`${expanded === user.id ? "Thu gọn hồ sơ" : "Xem hồ sơ tài khoản"}: ${user.display_name}`}
                  expanded={expanded === user.id}
                  icon={expanded === user.id ? "close" : "documents"}
                  minHeight={44}
                  secondary
                  onPress={() =>
                    setExpanded(expanded === user.id ? null : user.id)
                  }
                />
              </View>
            </View>
            {expanded === user.id && (
              <AdminAccountDetails
                userId={user.id}
                createdAt={user.created_at}
                onOpenDecisions={() => onOpenDecisions(user)}
              >
                {user.suspended && (
                  <ModerationAction
                    target={user.id}
                    name={user.display_name}
                    actions={["restore"]}
                    onChanged={onChanged}
                  />
                )}
              </AdminAccountDetails>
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

async function loadOverviewActivity() {
  return (await loadHistory(0, 3)).map((row) => ({
    id: row.id,
    title: auditLabels[row.action] ?? "Thao tác quản trị",
    actor: row.actor?.display_name ?? "Tài khoản không hiển thị",
    created_at: row.created_at,
  }));
}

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
