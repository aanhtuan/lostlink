import { useCallback, useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { Link, useFocusEffect } from "expo-router";
import { rpc } from "./client";
import { useSession } from "./session";
import {
  Button,
  Card,
  ErrorText,
  Field,
  useAction,
  useI18n,
  useStyles,
} from "./ui";

export type Sanction = {
  id: string;
  case_id: string;
  user_id: string;
  action: string;
  reason: string;
  expires_at: string | null;
  revoked_at: string | null;
  effective?: boolean;
  appeal: string | null;
  appeal_status: string;
  appeal_response: string | null;
};
type Case = {
  id: string;
  claim_id: string;
  reason: string;
  resolved: boolean;
  decision_reason?: string;
  findings?: string;
  resolution?: string;
  response_due_at?: string | null;
  handover_finding?: "confirmed" | "unverified" | null;
};
export type AccountSummary = {
  display_name: string;
  is_admin: boolean;
  suspended: boolean;
  sanctions: Sanction[];
  cases: Case[];
};
type Record = {
  case: Case;
  claim_status?: string;
  participants: { id: string; display_name: string }[];
  statements: { user_id: string; body: string }[];
  meetings: { place?: string; scheduled_at: string; status: string }[];
  events: { event: string; created_at: string }[];
  sanction: Sanction | null;
};
const actions: { value: string; label: string }[] = [
  { value: "none", label: "Không áp dụng chế tài" },
  { value: "warning", label: "Cảnh cáo" },
  { value: "claim_restriction", label: "Hạn chế tạo yêu cầu 7 ngày" },
  { value: "suspension", label: "Đình chỉ hoạt động 7 ngày" },
];
const actionName = (action: string) =>
  actions.find((x) => x.value === action)?.label || action;
const appealName: { [key: string]: string } = {
  none: "Chưa khiếu nại",
  pending: "Đang chờ xét khiếu nại",
  upheld: "Giữ nguyên quyết định",
  revoked: "Đã thu hồi quyết định",
};
const eventName: { [key: string]: string } = {
  delivery_confirmed: "Người giao đã xác nhận giao đồ",
  code_issued: "Người nhận đã tạo mã",
  delivery_reported: "Người giao báo đã giao (chưa xác thực)",
  verified: "Đã xác thực mã bàn giao",
  invalidated: "Đã vô hiệu mã theo lịch hẹn",
};

const resolutions = [
  { value: "reopen", label: "Mở lại yêu cầu" },
  { value: "close_confirmed", label: "Đóng: đã xác minh bàn giao" },
  { value: "close_unverified", label: "Đóng: chưa xác minh được" },
] as const;
type Resolution = (typeof resolutions)[number]["value"];

export function CaseRecord({
  caseId,
  admin = false,
  title,
  autoOpen = false,
  refreshKey,
  onChanged,
}: {
  caseId: string;
  admin?: boolean;
  title?: string;
  autoOpen?: boolean;
  refreshKey?: string;
  onChanged?: () => Promise<void>;
}) {
  const { session } = useSession();
  const styles = useStyles();
  const [record, setRecord] = useState<Record | null>(null);
  const [initial, setInitial] = useState<"loading" | "error" | "done">(
    autoOpen ? "loading" : "done",
  );
  const manuallyOpened = useRef(false);
  useEffect(() => {
    if (!autoOpen && !manuallyOpened.current) return;
    let active = true;
    void rpc<Record>("case_record", { p_case_id: caseId }).then(
      (value) => {
        if (active) {
          setRecord(value);
          setInitial("done");
        }
      },
      () => {
        if (active) setInitial("error");
      },
    );
    return () => {
      active = false;
    };
  }, [autoOpen, caseId, refreshKey]);
  const [statement, setStatement] = useState("");
  const [findings, setFindings] = useState("");
  const [reason, setReason] = useState("");
  const [target, setTarget] = useState("");
  const [action, setAction] = useState("none");
  const [resolution, setResolution] = useState<Resolution | null>(null);
  const [clock, setClock] = useState(Date.now);
  const deadline = Date.parse(record?.case.response_due_at ?? "");
  useEffect(() => {
    const delay = deadline - Date.now();
    if (!Number.isFinite(delay) || record?.case.resolved) return;
    const timer = setTimeout(() => setClock(Date.now()), Math.max(0, delay) + 100);
    return () => clearTimeout(timer);
  }, [deadline, record?.case.resolved]);
  const [heardBoth, setHeardBoth] = useState(false);
  const [preview, setPreview] = useState(false);
  const [notice, setNotice] = useState("");
  const a = useAction();
  async function load() {
    const updated = await rpc<Record>("case_record", { p_case_id: caseId });
    manuallyOpened.current = true;
    setRecord(updated);
    setClock(Date.now());
    setInitial("done");
  }
  const party = record?.participants.some((p) => p.id === session?.user.id);
  const hasDeadline = Number.isFinite(deadline);
  const deadlineExpired = hasDeadline && deadline <= clock;
  const answered =
    record?.participants.filter((p) =>
      record.statements.some((s) => s.user_id === p.id),
    ).length ?? 0;
  const canReview = hasDeadline && (deadlineExpired || answered === 2);
  const completed = record?.claim_status === "completed";
  const consequence =
    resolution === "reopen"
      ? "Hai bên sẽ hẹn lại. Xác nhận giao đồ cũ không còn hiệu lực."
      : resolution === "close_confirmed"
        ? "Giữ kết quả giao trả. Hai bên sẽ thấy quản trị viên đã xác minh việc bàn giao."
        : resolution === "close_unverified"
          ? completed
            ? "Hai bên sẽ thấy Chưa xác minh được bàn giao. Tin vẫn đóng để tránh giao trùng."
            : "Yêu cầu này sẽ đóng mà không ghi nhận đã giao đồ."
          : "";
  return (
    <View testID={`case-${caseId}`}>
      <Card>
        <Text accessibilityRole="header" aria-level={3} style={styles.h2}>
          {title ?? "Hồ sơ bàn giao"}
        </Text>
        {initial === "loading" ? (
          <Text accessibilityRole="status" style={styles.muted}>
            Đang tải lịch hẹn và giải trình…
          </Text>
        ) : (
          <>
            {initial === "error" && (
              <ErrorText error="Chưa tải được lịch hẹn và giải trình." />
            )}
            <View style={{ alignItems: "flex-start" }}>
              <Button
                title={
                  record
                    ? "Làm mới hồ sơ"
                    : autoOpen
                      ? "Thử tải lại hồ sơ"
                      : "Mở hồ sơ và giải trình"
                }
                secondary
                disabled={a.busy}
                onPress={() => a.run(load)}
              />
            </View>
          </>
        )}
        {record && (
          <>
            {autoOpen && (
              <Text style={styles.label}>Báo cáo và thông tin đối chiếu</Text>
            )}
            <Text style={styles.text}>{record.case.reason}</Text>
            <Text style={styles.muted}>
              {record.case.resolved
                ? "Đã có quyết định"
                : "Đang xem xét — báo cáo chưa phải kết luận vi phạm"}
            </Text>
            <Text style={styles.text}>
              Hai bên:{" "}
              {record.participants.map((p) => p.display_name).join(" · ")}
            </Text>
            {record.meetings.map((m, i) => (
              <Text key={i} style={styles.muted}>
                Lịch hẹn: {m.place ? `${m.place} · ` : ""}
                {new Date(m.scheduled_at).toLocaleString("vi-VN")} ·{" "}
                {m.status === "accepted"
                  ? "Đã đồng ý"
                  : m.status === "cancelled"
                    ? "Đã hủy"
                    : "Đề xuất"}
              </Text>
            ))}
            {record.events.map((e, i) => (
              <Text key={i} style={styles.muted}>
                {eventName[e.event] || e.event} ·{" "}
                {new Date(e.created_at).toLocaleString("vi-VN")}
              </Text>
            ))}
            <Text style={styles.label}>Giải trình của hai bên</Text>
            {!record.case.resolved && hasDeadline && (
              <View style={{ gap: 4 }}>
                <Text style={styles.text}>
                  Hạn giải trình: {new Date(deadline).toLocaleString("vi-VN")}
                </Text>
                <Text accessibilityRole="status" style={styles.muted}>
                  {deadlineExpired
                    ? "Đã hết hạn nhận giải trình."
                    : `Đã nhận ${answered}/2 giải trình.`}
                  {admin &&
                    (canReview
                      ? " Có thể ra quyết định."
                      : " Chờ cả hai bên phản hồi hoặc hết hạn 48 giờ.")}
                </Text>
                <Text style={styles.muted}>
                  Không phản hồi không đồng nghĩa với vi phạm.
                </Text>
              </View>
            )}
            {record.participants.map((p) => {
              const response = record.statements.find(
                (s) => s.user_id === p.id,
              );
              return (
                <Text key={p.id} style={response ? styles.text : styles.muted}>
                  {p.display_name}: {response?.body ?? "Chưa gửi giải trình"}
                </Text>
              );
            })}
            {party &&
              !record.case.resolved &&
              hasDeadline &&
              !deadlineExpired && (
                <>
                  <Field
                    label="Giải trình của bạn (10–2000 ký tự)"
                    value={statement}
                    onChangeText={setStatement}
                    multiline
                    maxLength={2000}
                  />
                  <Button
                    title="Gửi / cập nhật giải trình"
                    disabled={a.busy || statement.trim().length < 10}
                    onPress={() =>
                      a.run(async () => {
                        await rpc("submit_case_statement", {
                          p_case_id: caseId,
                          p_body: statement,
                        });
                        setNotice("Đã lưu giải trình của bạn.");
                        await load();
                      })
                    }
                  />
                </>
              )}
            {record.case.resolved && (
              <>
                <Text style={styles.text}>Căn cứ: {record.case.findings}</Text>
                <Text style={styles.text}>
                  Lý do quyết định: {record.case.decision_reason}
                </Text>
                <Text style={styles.muted}>
                  {record.case.resolution === "reopen"
                    ? "Mở lại yêu cầu; cần hẹn lại trước khi giao đồ."
                    : record.case.handover_finding === "confirmed"
                      ? "Đã đóng hồ sơ. Quản trị viên đã xác minh việc bàn giao."
                      : record.case.handover_finding === "unverified"
                        ? "Đã đóng hồ sơ. Chưa xác minh được bàn giao."
                        : "Đã đóng hồ sơ. Lịch sử bàn giao được giữ lại."}
                </Text>
              </>
            )}
            {admin && party && !record.case.resolved && (
              <Text style={styles.muted}>
                Cần quản trị viên khác xử lý vì bạn là một bên trong hồ sơ.
              </Text>
            )}
            {admin && !party && !record.case.resolved && (
              <>
                <Text
                  accessibilityRole="header"
                  aria-level={4}
                  style={styles.h2}
                >
                  Ra quyết định
                </Text>
                <Text style={styles.muted}>
                  Đối chiếu thông tin ở trên, chọn cách xử lý và xem lại trước
                  khi lưu.
                </Text>
                <Field
                  label="Căn cứ đã xác minh"
                  value={findings}
                  onChangeText={(v) => {
                    setFindings(v);
                    setPreview(false);
                  }}
                  multiline
                  maxLength={2000}
                />
                <Field
                  label="Lý do quyết định gửi cho hai bên"
                  value={reason}
                  onChangeText={(v) => {
                    setReason(v);
                    setPreview(false);
                  }}
                  multiline
                  maxLength={2000}
                />
                <View style={styles.row}>
                  {resolutions
                    .filter((x) => completed || x.value !== "close_confirmed")
                    .map((x) => (
                      <Button
                        key={x.value}
                        title={`${resolution === x.value ? "Đã chọn: " : ""}${x.label}`}
                        secondary
                        onPress={() => {
                          setResolution(x.value);
                          setPreview(false);
                        }}
                      />
                    ))}
                </View>
                {consequence && !preview && (
                  <Text style={styles.muted}>{consequence}</Text>
                )}
                <Text style={styles.label}>
                  Xử lý tài khoản sau khi xem xét
                </Text>
                {actions.map((x) => (
                  <Button
                    key={x.value}
                    title={`${action === x.value ? "Đã chọn: " : ""}${x.label}`}
                    secondary
                    onPress={() => {
                      setAction(x.value);
                      setPreview(false);
                    }}
                  />
                ))}
                {action !== "none" && (
                  <>
                    <Text style={styles.label}>
                      Tài khoản được xác định vi phạm
                    </Text>
                    {record.participants.map((p) => (
                      <Button
                        key={p.id}
                        title={`${target === p.id ? "Đã chọn: " : "Xử lý: "}${p.display_name}`}
                        secondary
                        onPress={() => {
                          setTarget(p.id);
                          setPreview(false);
                        }}
                      />
                    ))}
                    <Button
                      title={
                        heardBoth
                          ? "Đã xác nhận cơ hội giải trình cho cả hai bên"
                          : "Xác nhận đã cho cả hai bên cơ hội giải trình"
                      }
                      secondary
                      onPress={() => {
                        setHeardBoth(!heardBoth);
                        setPreview(false);
                      }}
                    />
                  </>
                )}
                <Button
                  title="Xem lại quyết định"
                  secondary
                  disabled={
                    a.busy ||
                    !canReview ||
                    !resolution ||
                    findings.trim().length < 10 ||
                    reason.trim().length < 10 ||
                    (action !== "none" && (!target || !heardBoth))
                  }
                  onPress={() => setPreview(true)}
                />
                {preview && (
                  <>
                    <Text
                      accessibilityRole="header"
                      aria-level={4}
                      style={styles.label}
                    >
                      Kết quả sẽ gửi cho hai bên
                    </Text>
                    <Text style={styles.text}>{consequence}</Text>
                    <Text style={styles.text}>
                      {actionName(action)}
                      {target && action !== "none"
                        ? ` với ${record.participants.find((p) => p.id === target)?.display_name}. Người bị xử lý có quyền khiếu nại.`
                        : "."}
                    </Text>
                    <Button
                      title="Lưu quyết định đã xem xét"
                      disabled={a.busy || !canReview || !resolution}
                      onPress={() =>
                        a.run(async () => {
                          if (!resolution) return;
                          await rpc("review_case", {
                            p_case_id: caseId,
                            p_resolution: resolution,
                            p_target: target || null,
                            p_action: action,
                            p_reason: reason,
                            p_findings: findings,
                            p_heard_both: heardBoth,
                          });
                          setPreview(false);
                          setNotice(
                            "Đã lưu quyết định và thông báo cho hai bên.",
                          );
                          setRecord(
                            (previous) =>
                              previous && {
                                ...previous,
                                case: {
                                  ...previous.case,
                                  resolved: true,
                                  resolution:
                                    resolution === "reopen"
                                      ? "reopen"
                                      : "close",
                                  handover_finding:
                                    resolution === "close_confirmed"
                                      ? "confirmed"
                                      : resolution === "close_unverified"
                                        ? "unverified"
                                        : null,
                                  findings: findings.trim(),
                                  decision_reason: reason.trim(),
                                },
                              },
                          );
                          await onChanged?.();
                          await load();
                        })
                      }
                    />
                  </>
                )}
              </>
            )}
          </>
        )}
        {Boolean(notice) && (
          <Text accessibilityRole="status" style={styles.text}>
            {notice}
          </Text>
        )}
        <ErrorText error={a.error} />
      </Card>
    </View>
  );
}

function OwnSanction({
  sanction,
  refresh,
}: {
  sanction: Sanction;
  refresh: () => Promise<void>;
}) {
  const [body, setBody] = useState("");
  const styles = useStyles();
  const a = useAction();
  return (
    <Card>
      <Text style={styles.h2}>{actionName(sanction.action)}</Text>
      <Text style={styles.text}>{sanction.reason}</Text>
      <Text style={styles.muted}>
        {sanction.effective
          ? "Đang có hiệu lực"
          : sanction.revoked_at
            ? "Đã thu hồi"
            : "Đã hết hạn"}
        {sanction.expires_at
          ? ` · Đến ${new Date(sanction.expires_at).toLocaleString("vi-VN")}`
          : ""}
      </Text>
      <Text style={styles.text}>{appealName[sanction.appeal_status]}</Text>
      {sanction.appeal_response && (
        <Text style={styles.text}>
          Kết quả xem xét: {sanction.appeal_response}
        </Text>
      )}
      {sanction.effective && sanction.appeal_status === "none" && (
        <>
          <Field
            label="Lý do khiếu nại quyết định"
            value={body}
            onChangeText={setBody}
            multiline
            maxLength={2000}
          />
          <Button
            title="Gửi khiếu nại quyết định"
            disabled={a.busy || body.trim().length < 10}
            onPress={() =>
              a.run(async () => {
                await rpc("appeal_sanction", {
                  p_sanction_id: sanction.id,
                  p_body: body,
                });
                setBody("");
                await refresh();
              })
            }
          />
        </>
      )}
      <CaseRecord caseId={sanction.case_id} />
      <ErrorText error={a.error} />
    </Card>
  );
}

export function AccountAccountability({
  claimId,
  refreshKey,
}: {
  claimId?: string;
  refreshKey?: string;
}) {
  const styles = useStyles();
  const { tr } = useI18n();
  const [data, setData] = useState<AccountSummary | null>(null);
  const [error, setError] = useState("");
  useFocusEffect(
    useCallback(() => {
      let active = true;
      rpc<AccountSummary>("my_accountability")
        .then((result) => {
          if (active) {
            setData(result);
            setError("");
          }
        })
        .catch(() => {
          if (active) setError("Chưa tải được hồ sơ. Vui lòng thử lại.");
        });
      return () => {
        active = false;
      };
    }, [claimId, refreshKey]),
  );
  async function load() {
    try {
      setData(await rpc<AccountSummary>("my_accountability"));
      setError("");
    } catch {
      setError("Chưa tải được hồ sơ. Vui lòng thử lại.");
    }
  }
  const cases =
    data?.cases.filter((c) => !claimId || c.claim_id === claimId) || [];
  return (
    <>
      <Card>
        <Text accessibilityRole="header" aria-level={2} style={styles.h2}>
          {claimId
            ? tr("Hồ sơ báo cáo và giải trình", "Case Record & Statements")
            : tr("Quy định và quyền khiếu nại", "Policy & Appeal Rights")}
        </Text>
        {!claimId && (
          <>
            <Text style={styles.text}>
              {tr(
                "Người giao xác nhận đã giao thì giao trả hoàn tất ngay và bạn nhận được thông báo. Nếu chưa nhận được đồ, hãy mở yêu cầu để báo cáo. Báo cáo hoặc không phản hồi không tự động dẫn đến xử phạt.",
                "When the holder confirms delivery, handover completes immediately and notifies you. If you did not receive the item, open the claim to report it. Reports or silence never trigger automatic penalties.",
              )}
            </Text>
            <Text style={styles.text}>
              {tr(
                "Hai bên có 48 giờ để giải trình. Sau khi cả hai đã phản hồi hoặc hết hạn, quản trị viên có thể cảnh cáo, hạn chế tạo yêu cầu nhận đồ 7 ngày hoặc đình chỉ hoạt động 7 ngày. Không phạt tiền. Bạn vẫn xem được hồ sơ và khiếu nại khi bị đình chỉ.",
                "Both parties have 48 hours to respond. After both respond or the deadline passes, administrators may issue a warning, a 7-day claim restriction, or a 7-day suspension. No monetary fines. Case records and appeals remain accessible during suspension.",
              )}
            </Text>
            {data?.suspended && (
              <Text accessibilityRole="alert" style={styles.text}>
                {tr(
                  "Hoạt động tài khoản đang tạm dừng. Bạn vẫn có thể xem hồ sơ, giải trình và khiếu nại tại đây.",
                  "Account activity is temporarily suspended. You can still view case records, statements, and appeals here.",
                )}
              </Text>
            )}
          </>
        )}
        <Button
          title={tr("Làm mới hồ sơ tài khoản", "Refresh case records")}
          secondary
          onPress={() => {
            void load();
          }}
        />
        <ErrorText error={error} />
        {!cases.length && (
          <Text style={styles.muted}>
            {tr("Chưa có hồ sơ báo cáo liên quan.", "No related case records.")}
          </Text>
        )}
      </Card>
      {!claimId &&
        data?.sanctions.map((s) => (
          <OwnSanction key={s.id} sanction={s} refresh={load} />
        ))}
      {cases
        .filter(
          (c) => claimId || !data?.sanctions.some((s) => s.case_id === c.id),
        )
        .map((c) => (
          <View key={c.id} style={{ gap: 12 }}>
            {!claimId && (
              <Link
                href={{ pathname: "/claim/[id]", params: { id: c.claim_id } }}
                style={styles.text}
              >
                Xem yêu cầu liên quan →
              </Link>
            )}
            <CaseRecord caseId={c.id} refreshKey={refreshKey} />
          </View>
        ))}
    </>
  );
}

export function SanctionReview({
  sanction,
  accountName,
  onChanged,
}: {
  sanction: Sanction;
  accountName: string;
  onChanged: () => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const styles = useStyles();
  const [choice, setChoice] = useState<boolean | null>(null);
  const a = useAction();
  return (
    <Card>
      <Text style={styles.h2}>{actionName(sanction.action)}</Text>
      <Text style={styles.label}>Tài khoản: {accountName}</Text>
      <Text style={styles.text}>{sanction.reason}</Text>
      <Text style={styles.muted}>
        {sanction.revoked_at ? "Đã thu hồi" : "Quyết định đã ban hành"} ·{" "}
        {appealName[sanction.appeal_status]}
      </Text>
      {sanction.appeal && (
        <Text style={styles.text}>Khiếu nại: {sanction.appeal}</Text>
      )}
      {sanction.appeal_response && (
        <Text style={styles.text}>Kết quả: {sanction.appeal_response}</Text>
      )}
      <CaseRecord caseId={sanction.case_id} admin />
      {!sanction.revoked_at && (
        <>
          <Field
            label="Lý do xét lại hoặc thu hồi quyết định"
            value={reason}
            onChangeText={(v) => {
              setReason(v);
              setChoice(null);
            }}
            multiline
            maxLength={2000}
          />
          <View style={styles.row}>
            {sanction.appeal_status === "pending" && (
              <Button
                title="Chọn giữ nguyên quyết định"
                secondary
                disabled={a.busy || reason.trim().length < 10}
                onPress={() => setChoice(false)}
              />
            )}
            <Button
              title="Chọn thu hồi quyết định"
              secondary
              disabled={a.busy || reason.trim().length < 10}
              onPress={() => setChoice(true)}
            />
          </View>
          {choice !== null && (
            <>
              <Text style={styles.text}>
                {choice
                  ? "Thu hồi chế tài và gỡ hạn chế do quyết định này."
                  : "Giữ nguyên chế tài sau khi xét khiếu nại."}
              </Text>
              <Button
                title="Xác nhận kết quả xét lại"
                disabled={a.busy}
                onPress={() =>
                  a.run(async () => {
                    await rpc("resolve_sanction_appeal", {
                      p_sanction_id: sanction.id,
                      p_revoke: choice,
                      p_reason: reason,
                    });
                    setChoice(null);
                    await onChanged();
                  })
                }
              />
            </>
          )}
        </>
      )}
      <ErrorText error={a.error} />
    </Card>
  );
}
