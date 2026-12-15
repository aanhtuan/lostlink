import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Pressable, Text, View, useWindowDimensions } from "react-native";
import { Link, useFocusEffect } from "expo-router";
import {
  AdminDashboard,
  type AdminSection,
  type QueueKind,
} from "./AdminDashboard";
import { AdminOverview, type OverviewMetric } from "./AdminOverview";
import { AdminAccountDetails } from "./AdminAccountDetails";
import { Icon } from "./icons";
import { FadeInView, SkeletonBox } from "./motion";
import { font, radius, space, useTheme } from "./theme";
import { CaseRecord, SanctionReview, type Sanction } from "./Accountability";
import { reportStatusKey, rpc, supabase, unwrap, type Report } from "./client";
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
  | "return_unverified"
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
  resolved: boolean;
  resolved_at: string | null;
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
const postFields =
  "id,title,description,area,kind,status,hidden,return_unverified,owner_id";
const caseFields = `id,report_id,claim_id,creator_id,reason,created_at,decision_reason,resolved,resolved_at,report:reports(${postFields})`;
const caseKind = (row: Abuse) =>
  row.claim_id === null ? "Tin bị báo cáo" : "Tranh chấp bàn giao";
const caseTitle = (row: Abuse) => row.report?.title ?? caseKind(row);
const reference = (id: string) => id.slice(0, 8).toUpperCase();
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
  const [selectedCase, setSelectedCase] = useState<string | null>(null);
  function openCase(row: Abuse) {
    setNotice("");
    setSelectedCase(row.id);
  }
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
      refresh={refresh}
    >
      {!!notice && !selectedCase && (
        <Card style={{ padding: space.md }}>
          <Text accessibilityRole="status" style={styles.text}>
            {notice}
          </Text>
        </Card>
      )}
      {selectedCase && (
        <CaseDetail
          key={selectedCase}
          id={selectedCase}
          version={version}
          notice={notice}
          backLabel={section === "overview" ? "Về tổng quan" : "Về hàng đợi"}
          onBack={() => {
            setSelectedCase(null);
            setNotice("");
          }}
          onChanged={changed}
        />
      )}
      {section === "overview" && !selectedCase && (
        <AdminOverview
          version={version}
          loadCounts={loadOverviewCount}
          loadCases={loadOverviewCases}
          loadActivity={loadOverviewActivity}
          onOpenCase={openCase}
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
      )}
      {section === "queue" && !selectedCase && (
        <Queue
          version={version}
          kind={queue.kind}
          status={queue.status}
          onChange={setQueue}
          onOpenCase={openCase}
        />
      )}
      {section === "posts" && <Posts version={version} onChanged={changed} />}
      {section === "sanctions" && (
        <Decisions
          version={version}
          onChanged={() =>
            changed(
              "Đã lưu kết quả xét lại. Có thể xem trong Tất cả quyết định.",
            )
          }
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
  flush = false,
}: {
  load: PageLoader<T>;
  version: number;
  empty: string;
  render: (row: T) => ReactNode;
  flush?: boolean;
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
    <View style={{ gap: flush ? 0 : 12 }}>
      {busy && (
        <View
          accessibilityRole="status"
          accessibilityLabel="Đang tải dữ liệu quản trị"
          style={{ gap: space.sm, padding: flush ? space.lg : 0 }}
        >
          {[0, 1, 2].map((i) => (
            <SkeletonBox
              key={i}
              style={{
                width: "100%",
                height: flush ? 54 : 76,
                borderRadius: radius.sm,
              }}
            />
          ))}
        </View>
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
        <Text style={[styles.muted, flush && { padding: space.lg }]}>
          {empty}
        </Text>
      )}
      {!busy &&
        result.rows.slice(0, pageSize).map((row, index) => (
          <FadeInView
            key={row.id}
            delay={Math.min(index * 30, 180)}
            duration={280}
            distance={6}
          >
            {render(row)}
          </FadeInView>
        ))}
      {(page > 0 || (result?.rows.length ?? 0) > pageSize) && (
        <View style={[styles.row, flush && { padding: space.lg }]}>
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
  kind,
  status,
  onChange,
  onOpenCase,
}: {
  version: number;
  onOpenCase: (row: Abuse) => void;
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
      <View style={{ gap: 6 }}>
        <Text accessibilityRole="header" aria-level={2} style={styles.title}>
          Hàng đợi hồ sơ
        </Text>
        <Text style={styles.muted}>
          Chọn Xem hồ sơ để đọc báo cáo và ra quyết định. Khiếu nại về chế tài
          nằm ở mục Chế tài và khiếu nại.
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
        {closed ? "Quyết định mới nhất trước" : "Hồ sơ chờ lâu nhất trước"}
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
        render={(row) => <QueueRow row={row} onOpen={() => onOpenCase(row)} />}
      />
    </>
  );
}

function QueueRow({ row, onOpen }: { row: Abuse; onOpen: () => void }) {
  const styles = useStyles();
  const { colors, isDark } = useTheme();
  const { dateLocale } = useI18n();
  const [hovered, setHovered] = useState(false);
  const isDispute = row.claim_id !== null;

  return (
    <Pressable
      testID={`admin-queue-${row.id}`}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={{
        backgroundColor: hovered
          ? isDark
            ? "#17171a"
            : colors.surface
          : colors.card,
        borderWidth: 1,
        borderColor: hovered
          ? isDark
            ? "#38383f"
            : colors.inputLine
          : colors.line,
        borderRadius: radius.card,
        padding: space.lg,
        gap: space.sm,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: space.sm,
        }}
      >
        <View style={[styles.row, { gap: 6 }]}>
          <StatusBadge
            label={caseKind(row)}
            tone={isDispute ? "amber" : "neutral"}
            uppercase={false}
          />
          <StatusBadge
            label={row.resolved ? "Đã xử lý" : "Đang chờ"}
            tone={row.resolved ? "emerald" : "amber"}
            dot={!row.resolved}
            uppercase={false}
          />
        </View>
        <Text
          style={[styles.muted, { fontFamily: font.mono, fontSize: 12 }]}
        >
          #{reference(row.id)}
        </Text>
      </View>

      <Text accessibilityRole="header" aria-level={3} style={styles.h2}>
        {caseTitle(row)}
      </Text>
      <Text numberOfLines={2} style={[styles.text, { color: colors.muted }]}>
        {row.reason}
      </Text>

      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: space.sm,
          paddingTop: space.sm,
          marginTop: 2,
          borderTopWidth: 1,
          borderColor: colors.line,
        }}
      >
        <Text
          style={[styles.muted, { fontFamily: font.mono, fontSize: 12 }]}
        >
          {row.resolved_at ? "Đã xử lý · " : "Tiếp nhận · "}
          {new Date(row.resolved_at ?? row.created_at).toLocaleString(
            dateLocale,
          )}
        </Text>
        <Button
          title="Xem hồ sơ"
          accessibilityLabel={`Xem hồ sơ: ${caseTitle(row)}, mã ${reference(row.id)}`}
          icon="arrowRight"
          secondary
          minHeight={44}
          onPress={onOpen}
        />
      </View>
    </Pressable>
  );
}

function CaseDetail({
  id,
  version,
  notice,
  backLabel,
  onBack,
  onChanged,
}: {
  id: string;
  version: number;
  notice: string;
  backLabel: string;
  onBack: () => void;
  onChanged: Changed;
}) {
  const styles = useStyles();
  const { dateLocale } = useI18n();
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{
    row: Abuse | null;
    request: string;
    error: string;
  }>();
  const request = `${version}:${retry}`;
  const busy = result?.request !== request;
  useEffect(() => {
    let active = true;
    void loadCase(id)
      .then((row) => {
        if (active)
          setResult({
            row,
            request,
            error: row ? "" : "Hồ sơ không còn hiển thị.",
          });
      })
      .catch(() => {
        if (active)
          setResult((previous) => ({
            row: previous?.row ?? null,
            request,
            error: "Chưa tải được hồ sơ. Vui lòng thử lại.",
          }));
      });
    return () => {
      active = false;
    };
  }, [id, request]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const heading = document.getElementById("admin-case-title");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus();
    }
  }, [id]);

  const row = result?.row;
  return (
    <>
      <View style={{ alignItems: "flex-start" }}>
        <Button
          title={backLabel}
          icon="arrowLeft"
          secondary
          minHeight={44}
          onPress={onBack}
        />
      </View>
      <View style={{ gap: space.xs }}>
        <Text
          nativeID="admin-case-title"
          accessibilityRole="header"
          aria-level={2}
          style={styles.h2}
        >
          Chi tiết hồ sơ
        </Text>
        {row && (
          <View style={styles.row}>
            <Text style={styles.muted}>
              {caseKind(row)} · #{reference(id)}
            </Text>
            <StatusBadge
              label={row.resolved ? "Đã xử lý" : "Đang chờ"}
              tone={row.resolved ? "neutral" : "amber"}
              uppercase={false}
            />
          </View>
        )}
        {row && (
          <Text style={styles.muted}>
            Tiếp nhận: {new Date(row.created_at).toLocaleString(dateLocale)}
            {row.resolved_at
              ? ` · Xử lý: ${new Date(row.resolved_at).toLocaleString(dateLocale)}`
              : ""}
          </Text>
        )}
      </View>
      {!!notice && (
        <Card style={{ padding: space.md }}>
          <Text accessibilityRole="status" style={styles.text}>
            {notice}
          </Text>
        </Card>
      )}
      {busy && (
        <Text accessibilityRole="status" style={styles.muted}>
          Đang cập nhật hồ sơ…
        </Text>
      )}
      {!busy && result?.error && (
        <View style={{ alignItems: "flex-start", gap: space.sm }}>
          <ErrorText error={result.error} />
          <Button
            title="Thử tải lại"
            secondary
            onPress={() => setRetry((value) => value + 1)}
          />
        </View>
      )}
      {row &&
        (row.claim_id === null ? (
          <Complaint
            row={row}
            allowDecision={!busy && !result?.error}
            onChanged={onChanged}
          />
        ) : (
          <CaseRecord
            caseId={id}
            admin
            autoOpen
            title={caseTitle(row)}
            onChanged={() =>
              onChanged(
                "Đã lưu quyết định tranh chấp. Hồ sơ nằm trong Đã xử lý.",
              )
            }
          />
        ))}
    </>
  );
}

async function loadCase(id: string) {
  const { data, error } = await supabase
    .from("abuse_reports")
    .select(caseFields)
    .eq("id", id)
    .maybeSingle<Abuse>();
  if (error) throw error;
  if (data?.resolved && data.claim_id === null) {
    const decision = unwrap(
      await supabase
        .from("audit_log")
        .select("note")
        .eq("target", id)
        .in("action", ["resolve_abuse", "resolve_abuse_hide"])
        .order("id", { ascending: false })
        .limit(1)
        .maybeSingle<{ note: string }>(),
    );
    return { ...data, decision_reason: decision?.note ?? data.decision_reason };
  }
  return data;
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
    .select(caseFields)
    .eq("resolved", closed);
  if (kind === "disputes") query.not("claim_id", "is", null);
  else if (kind === "complaints") query.is("claim_id", null);
  return unwrap(
    await query
      .order(closed ? "resolved_at" : "created_at", {
        ascending: !closed,
        nullsFirst: false,
      })
      .order("id")
      .range(start, end)
      .returns<Abuse[]>(),
  );
}

function PostDetails({ post }: { post: Post }) {
  const styles = useStyles();
  const { stateLabel } = useI18n();
  return (
    <>
      <View style={styles.row}>
        <StatusBadge label={post.kind === "LOST" ? "Báo mất" : "Nhặt được"} />
        <StatusBadge
          label={post.hidden ? "Đã ẩn" : "Không bị ẩn"}
          tone={post.hidden ? "amber" : "neutral"}
        />
        <Text style={styles.muted}>
          {stateLabel(reportStatusKey(post.status, post.return_unverified))} ·{" "}
          {post.area}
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
  allowDecision,
  onChanged,
}: {
  row: Abuse;
  allowDecision: boolean;
  onChanged: Changed;
}) {
  const styles = useStyles();
  const { session } = useSession();
  const conflict =
    row.creator_id === session?.user.id ||
    row.report?.owner_id === session?.user.id;
  return (
    <Card>
      {row.report && <PostDetails post={row.report} />}
      <Text style={styles.label}>Nội dung báo cáo</Text>
      <Text style={styles.text}>{row.reason}</Text>
      {row.resolved ? (
        <Text style={styles.text}>
          Lý do xử lý: {row.decision_reason || "Chưa có ghi chú."}
        </Text>
      ) : conflict ? (
        <Text style={styles.muted}>
          Cần quản trị viên khác xử lý vì tài khoản của bạn có liên quan.
        </Text>
      ) : allowDecision ? (
        <ModerationAction
          target={row.id}
          name={row.report?.title ?? "Tin bị báo cáo"}
          actions={
            row.report && !row.report.hidden
              ? ["resolve_abuse", "resolve_abuse_hide"]
              : ["resolve_abuse"]
          }
          onChanged={() =>
            onChanged(
              "Đã lưu quyết định về tin đăng. Hồ sơ nằm trong Đã xử lý.",
            )
          }
        />
      ) : null}
    </Card>
  );
}

function ModerationAction({
  target,
  name,
  actions,
  onChanged,
  renderActions,
}: {
  target: string;
  name: string;
  actions: Action[];
  onChanged: Changed;
  renderActions?: (actions: ReactNode) => ReactNode;
}) {
  const styles = useStyles();
  const [choice, setChoice] = useState<Action | null>(null);
  const [note, setNote] = useState("");
  const [ownerMessage, setOwnerMessage] = useState("");
  const needsOwnerMessage = choice === "hide" || choice === "resolve_abuse_hide";
  const a = useAction();
  const buttons = (
    <View style={styles.row}>
      {actions.map((action) => (
        <Button
          key={action}
          title={labels[action]}
          secondary
          expanded={choice === action}
          disabled={a.busy}
          onPress={() => {
            setChoice(action);
            setNote("");
            setOwnerMessage("");
            a.setError("");
          }}
        />
      ))}
    </View>
  );
  return (
    <>
      {renderActions ? renderActions(buttons) : buttons}
      {choice && actions.includes(choice) && (
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>
            {labels[choice]}: {name}
          </Text>
          <Field
            label="Lý do xử lý"
            hint="Ghi ít nhất 5 ký tự. Nội dung này chỉ dùng trong hồ sơ quản trị."
            value={note}
            onChangeText={setNote}
            editable={!a.busy}
            multiline
            maxLength={2000}
          />
          {needsOwnerMessage && (
            <Field
              label="Lý do gửi chủ tin"
              hint="Chủ tin sẽ đọc nội dung này trong Thông báo. Ghi ít nhất 5 ký tự và không nêu danh tính người báo cáo."
              value={ownerMessage}
              onChangeText={setOwnerMessage}
              editable={!a.busy}
              multiline
              maxLength={500}
            />
          )}
          {choice === "unhide" && (
            <Text style={styles.muted}>
              Chủ tin sẽ nhận thông báo rằng tin đã được bỏ ẩn.
            </Text>
          )}
          <ErrorText error={a.error} />
          <View style={styles.row}>
            <Button
              title="Xác nhận thao tác"
              loading={a.busy}
              disabled={
                note.trim().length < 5 ||
                (needsOwnerMessage && ownerMessage.trim().length < 5)
              }
              onPress={() =>
                a.run(async () => {
                  await rpc("admin_action", {
                    p_action: choice,
                    p_target: target,
                    p_note: note,
                    ...(needsOwnerMessage ? { p_owner_message: ownerMessage } : {}),
                  });
                  setChoice(null);
                  setNote("");
                  setOwnerMessage("");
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
  inline = false,
  onSearch,
}: {
  label: string;
  placeholder: string;
  initialTerm?: string;
  inline?: boolean;
  onSearch: (term: string) => void;
}) {
  const styles = useStyles();
  const [draft, setDraft] = useState(initialTerm);
  const search = () => onSearch(draft.trim());
  return (
    <View
      style={{
        gap: space.sm,
        flexDirection: inline ? "row" : "column",
        alignItems: inline ? "flex-end" : "stretch",
      }}
    >
      <View style={{ flex: inline ? 1 : undefined, minWidth: 0 }}>
        <Field
          label={label}
          placeholder={placeholder}
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={search}
          returnKeyType="search"
          maxLength={120}
        />
      </View>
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
    </View>
  );
}

const postColumns = { title: 2.4, kind: 1, status: 1.5, actions: 1.45 };

function Posts({ version, onChanged }: ListSection) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const table = width >= 1020;
  const [term, setTerm] = useState("");
  const [visibility, setVisibility] = useState("all");
  const [kind, setKind] = useState("all");
  const load = useCallback<PageLoader<PostSummary>>(
    async (start, end) => {
      const query = supabase
        .from("reports")
        .select("id,title,area,kind,status,hidden,return_unverified");
      if (term) query.ilike("title", literalPattern(term));
      if (visibility !== "all") query.eq("hidden", visibility === "hidden");
      if (kind !== "all") query.eq("kind", kind);
      return unwrap(
        await query
          .order("created_at", { ascending: false })
          .order("id")
          .range(start, end)
          .returns<PostSummary[]>(),
      );
    },
    [term, visibility, kind],
  );
  return (
    <>
      <View style={{ gap: 6 }}>
        <Text accessibilityRole="header" aria-level={2} style={styles.title}>
          Kiểm duyệt tin đăng
        </Text>
        <Text style={styles.muted}>
          Tìm tin, kiểm tra trạng thái và quản lý hiển thị công khai.
        </Text>
      </View>
      <Card style={{ padding: space.lg, gap: space.md }}>
        <Search
          label="Tên tin đăng"
          placeholder="Ví dụ: ví màu nâu"
          onSearch={setTerm}
          inline={width >= 660}
        />
        <View style={[styles.row, { gap: space.lg, alignItems: "flex-end" }]}>
          <View style={{ gap: space.xs }}>
            <Text style={styles.label}>Hiển thị</Text>
            <Chips
              value={visibility}
              options={{
                all: "Tất cả tin",
                visible: "Không bị ẩn",
                hidden: "Đã ẩn",
              }}
              onChange={setVisibility}
            />
          </View>
          <View style={{ gap: space.xs }}>
            <Text style={styles.label}>Loại tin</Text>
            <Chips
              value={kind}
              options={{ all: "Mọi loại", LOST: "Báo mất", FOUND: "Nhặt được" }}
              onChange={setKind}
            />
          </View>
        </View>
      </Card>
      <Card style={{ padding: 0, gap: 0, overflow: "hidden" }}>
        {table && (
          <View
            aria-hidden
            style={{
              flexDirection: "row",
              backgroundColor: colors.surface,
              paddingHorizontal: space.lg,
              paddingVertical: space.sm,
              gap: space.md,
            }}
          >
            {[
              ["Tin đăng", postColumns.title],
              ["Loại tin", postColumns.kind],
              ["Trạng thái / Hiển thị", postColumns.status],
              ["Thao tác", postColumns.actions],
            ].map(([label, grow]) => (
              <Text
                key={label}
                style={{
                  flex: Number(grow),
                  minWidth: 0,
                  fontSize: 11,
                  fontWeight: "600",
                  letterSpacing: 0.7,
                  textTransform: "uppercase",
                  color: colors.muted,
                }}
              >
                {label}
              </Text>
            ))}
          </View>
        )}
        <List
          key={JSON.stringify([term, visibility, kind])}
          load={load}
          version={version}
          flush
          empty="Không tìm thấy tin. Thử đổi từ khóa hoặc bộ lọc."
          render={(post) => (
            <PostRow post={post} table={table} onChanged={onChanged} />
          )}
        />
      </Card>
    </>
  );
}

type PostSummary = Pick<
  Post,
  "id" | "title" | "area" | "kind" | "status" | "hidden" | "return_unverified"
>;

function PostRow({
  post,
  table,
  onChanged,
}: {
  post: PostSummary;
  table: boolean;
  onChanged: Changed;
}) {
  const styles = useStyles();
  const { stateLabel } = useI18n();
  const { colors, isDark } = useTheme();
  const [hovered, setHovered] = useState(false);

  return (
    <Pressable
      testID="admin-post-row"
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={{
        borderTopWidth: 1,
        borderColor: colors.line,
        backgroundColor: hovered
          ? isDark
            ? "#17171a"
            : colors.surface
          : colors.card,
        paddingHorizontal: space.lg,
        paddingVertical: 14,
        gap: space.md,
      }}
    >
      <ModerationAction
        key={String(post.hidden)}
        target={post.id}
        name={post.title}
        actions={[post.hidden ? "unhide" : "hide"]}
        onChanged={onChanged}
        renderActions={(actions) => (
          <View
            style={{
              flexDirection: table ? "row" : "column",
              alignItems: table ? "center" : "stretch",
              gap: space.md,
            }}
          >
            <View
              style={{
                flex: table ? postColumns.title : undefined,
                minWidth: 0,
                gap: 4,
              }}
            >
              <Link
                href={{ pathname: "/report/[id]", params: { id: post.id } }}
                accessibilityLabel={`Xem chi tiết: ${post.title}`}
                style={[
                  styles.label,
                  {
                    color: colors.ink,
                    textDecorationLine: hovered ? "underline" : "none",
                  },
                ]}
                numberOfLines={2}
              >
                {post.title}
              </Link>
              <Text style={[styles.muted, { fontSize: 12.5 }]} numberOfLines={1}>
                {post.area}
              </Text>
            </View>
            <View
              style={{
                flex: table ? postColumns.kind : undefined,
                minWidth: 0,
                alignItems: "flex-start",
              }}
            >
              <StatusBadge
                label={post.kind === "LOST" ? "Báo mất" : "Nhặt được"}
                tone={post.kind === "LOST" ? "amber" : "emerald"}
              />
            </View>
            <View
              style={{
                flex: table ? postColumns.status : undefined,
                minWidth: 0,
                alignItems: "flex-start",
                gap: 4,
              }}
            >
              <Text style={[styles.muted, { fontSize: 12.5 }]}>
                {stateLabel(
                  reportStatusKey(post.status, post.return_unverified),
                )}
              </Text>
              <StatusBadge
                label={post.hidden ? "Đã ẩn" : "Đang hiển thị"}
                tone={post.hidden ? "amber" : "emerald"}
                dot
              />
            </View>
            <View
              style={{
                flex: table ? postColumns.actions : undefined,
                minWidth: 0,
                alignItems: "flex-start",
                gap: space.xs,
              }}
            >
              {actions}
            </View>
          </View>
        )}
      />
    </Pressable>
  );
}

function Decisions({
  version,
  onChanged,
  filter,
  onFilterChange,
  account,
  onClearAccount,
  onReturnAccount,
}: {
  version: number;
  onChanged: () => Promise<void>;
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
      <View style={{ gap: 6 }}>
        <Text accessibilityRole="header" aria-level={2} style={styles.title}>
          Quyết định và khiếu nại
        </Text>
        <Text style={styles.muted}>
          Xem quyết định đã ban hành hoặc lọc Khiếu nại chờ xét để xử lý yêu cầu
          xem lại.
        </Text>
      </View>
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
            onChanged={onChanged}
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
      <View style={{ gap: 6 }}>
        <Text accessibilityRole="header" aria-level={2} style={styles.title}>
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
  const { colors } = useTheme();
  const { dateLocale } = useI18n();
  return (
    <>
      <View style={{ gap: 6 }}>
        <Text accessibilityRole="header" aria-level={2} style={styles.title}>
          Nhật ký quản trị
        </Text>
        <Text style={styles.muted}>
          Mọi thao tác kiểm duyệt, ẩn tin và quyết định tranh chấp đều được lưu
          lại minh bạch.
        </Text>
      </View>
      <Card style={{ padding: 0, gap: 0, overflow: "hidden" }}>
        <List
          load={loadHistory}
          version={version}
          flush
          empty="Chưa có thao tác được ghi lại."
          render={(row) => (
            <View
              style={{
                flexDirection: "row",
                alignItems: "flex-start",
                gap: space.md,
                paddingHorizontal: space.lg,
                paddingVertical: 14,
                borderTopWidth: 1,
                borderColor: colors.line,
              }}
            >
              <View
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: radius.sm,
                  backgroundColor: colors.surface,
                  borderWidth: 1,
                  borderColor: colors.line,
                  alignItems: "center",
                  justifyContent: "center",
                  marginTop: 2,
                }}
              >
                <Icon name="clock" size={14} color={colors.muted} />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: space.sm,
                  }}
                >
                  <StatusBadge
                    label={auditLabels[row.action] ?? row.action}
                    tone="neutral"
                    uppercase={false}
                  />
                  <Text
                    style={[
                      styles.muted,
                      { fontFamily: font.mono, fontSize: 11.5 },
                    ]}
                  >
                    {new Date(row.created_at).toLocaleString(dateLocale)}
                  </Text>
                </View>
                <Text style={styles.text}>{row.note}</Text>
                <Text style={[styles.muted, { fontSize: 12.5 }]}>
                  {row.actor?.display_name ?? row.actor_id} ·{" "}
                  <Text style={{ fontFamily: font.mono }}>
                    Hồ sơ: {row.target}
                  </Text>
                </Text>
              </View>
            </View>
          )}
        />
      </Card>
    </>
  );
}
