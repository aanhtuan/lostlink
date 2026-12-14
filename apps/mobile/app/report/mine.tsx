import { useCallback, useState } from "react";
import { Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import {
  reportStatusKey,
  rpc,
  supabase,
  unwrap,
  type MyReportActivity,
  type Report,
} from "../../src/client";
import { useSession } from "../../src/session";
import { space } from "../../src/theme";
import {
  Button,
  Card,
  Chips,
  EmptyState,
  ErrorText,
  Gate,
  Page,
  Pagination,
  StatusBadge,
  useI18n,
  useStyles,
} from "../../src/ui";

const PAGE_SIZE = 12;
type OwnReport = Pick<
  Report,
  | "id"
  | "title"
  | "kind"
  | "status"
  | "area"
  | "category"
  | "hidden"
  | "return_unverified"
  | "self_recovered_at"
>;

export default function MyReports() {
  const { tr } = useI18n();
  return (
    <Page
      title={tr("Tin của tôi", "My posts")}
      subtitle={tr(
        "Xem tiến độ từng tin và việc cần làm tiếp để tìm hoặc trả đồ.",
        "Track each post and see what to do next.",
      )}
    >
      <Gate>
        <ReportManagement />
      </Gate>
    </Page>
  );
}

function ReportManagement() {
  const { session } = useSession();
  const userId = session!.user.id;
  const { tr } = useI18n();
  const s = useStyles();
  const [view, setView] = useState({ filter: "all", page: 1, revision: 0 });
  const { filter, page } = view;
  const retry = () =>
    setView((current) => ({ ...current, revision: current.revision + 1 }));
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [activityError, setActivityError] = useState(false);
  const [reports, setReports] = useState<OwnReport[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [activity, setActivity] = useState<Record<string, MyReportActivity>>(
    {},
  );

  useFocusEffect(
    useCallback(() => {
      let current = true;
      async function load() {
        const { filter, page } = view;
        setBusy(true);
        setError("");
        setActivityError(false);
        const first = (page - 1) * PAGE_SIZE;
        try {
          let query = supabase
            .from("reports")
            .select(
              "id,title,kind,status,area,category,hidden,return_unverified,self_recovered_at",
              { count: "exact" },
            )
            .eq("owner_id", userId);
          if (filter === "open")
            query = query.eq("status", "open").eq("hidden", false);
          if (filter === "closed")
            query = query.in("status", ["archived", "returned"]);
          const result = await query
            .order("created_at", { ascending: false })
            .order("id")
            .range(first, first + PAGE_SIZE - 1);
          const rows = unwrap(result) as OwnReport[];
          if (!current) return;
          const count = result.count ?? rows.length;
          if (page > 1 && count <= first) {
            setView((previous) => ({
              ...previous,
              page: Math.max(1, Math.ceil(count / PAGE_SIZE)),
            }));
            return;
          }
          setReports(rows);
          setTotalCount(count);
          setActivity({});
          if (rows.length) {
            try {
              const states = await rpc<MyReportActivity[]>(
                "my_report_activity",
                {
                  p_report_ids: rows.map(({ id }) => id),
                },
              );
              if (current)
                setActivity(
                  Object.fromEntries(
                    states.map((state) => [state.report_id, state]),
                  ),
                );
            } catch {
              if (current) setActivityError(true);
            }
          }
        } catch (err) {
          if (current)
            setError(err instanceof Error ? err.message : "Không thể tải tin");
        } finally {
          if (current) setBusy(false);
        }
      }
      void load();
      return () => {
        current = false;
      };
    }, [userId, view]),
  );

  return (
    <View style={{ gap: space.md }}>
      <View style={[s.row, { justifyContent: "space-between" }]}>
        <Chips
          value={filter}
          options={{
            all: tr("Tất cả", "All"),
            open: tr("Đang mở", "Open"),
            closed: tr("Đã kết thúc", "Closed"),
          }}
          onChange={(next) =>
            setView((current) => ({ ...current, filter: next, page: 1 }))
          }
        />
        <Button
          title={tr("Đăng tin mới", "New post")}
          icon="plus"
          minHeight={44}
          onPress={() => router.push("/report/new")}
        />
      </View>
      {busy ? (
        <Text style={s.muted} accessibilityLiveRegion="polite">
          {tr("Đang tải tin của bạn…", "Loading your posts…")}
        </Text>
      ) : error ? (
        <Card>
          <ErrorText error={error} />
          <Button
            title={tr("Thử tải lại", "Try again")}
            secondary
            onPress={retry}
          />
        </Card>
      ) : reports.length === 0 ? (
        <Card>
          <EmptyState
            icon="documents"
            title={
              filter === "all"
                ? tr("Bạn chưa đăng tin nào", "You haven’t posted yet")
                : tr("Không có tin trong mục này", "No posts in this view")
            }
            description={
              filter === "all"
                ? tr(
                    "Đăng tin mất hoặc nhặt đồ để bắt đầu.",
                    "Post a lost or found item to get started.",
                  )
                : tr(
                    "Chọn Tất cả để xem các tin khác của bạn.",
                    "Choose All to see your other posts.",
                  )
            }
          />
        </Card>
      ) : (
        <>
          {activityError && (
            <Card>
              <Text style={s.text}>
                {tr(
                  "Chưa tải được tiến độ. Bạn vẫn có thể mở từng tin.",
                  "Progress is unavailable. You can still open each post.",
                )}
              </Text>
              <Button
                title={tr("Tải lại tiến độ", "Reload progress")}
                secondary
                onPress={retry}
              />
            </Card>
          )}
          <Text style={s.muted} accessibilityLiveRegion="polite">
            {tr(`${totalCount} tin`, `${totalCount} posts`)}
          </Text>
          {reports.map((report) => (
            <MyReportCard
              key={report.id}
              report={report}
              activity={activity[report.id]}
            />
          ))}
          <Pagination
            page={page}
            totalPages={Math.ceil(totalCount / PAGE_SIZE)}
            totalItems={totalCount}
            onChange={(next) =>
              setView((current) => ({ ...current, page: next }))
            }
          />
        </>
      )}
    </View>
  );
}

function MyReportCard({
  report,
  activity,
}: {
  report: OwnReport;
  activity?: MyReportActivity;
}) {
  const { tr, categoryLabel, stateLabel } = useI18n();
  const s = useStyles();
  const lost = report.kind === "LOST";
  const open = report.status === "open" && !report.hidden;
  const claimState = activity?.next_claim_status;
  const claimId = open ? activity?.next_claim_id : null;
  const suggestions = open ? (activity?.suggestion_count ?? 0) : 0;
  let status = lost
    ? tr("Đang tìm đồ", "Looking for item")
    : tr("Đang tìm người mất", "Looking for owner");
  let hint = tr(
    "Mở tin để xem chi tiết và chỉnh sửa khi cần.",
    "Open the post to view or edit its details.",
  );
  let action = tr("Mở tin", "View post");
  let tone: "neutral" | "amber" | "emerald" | "red" = "neutral";

  if (report.hidden) {
    status = tr("Tin đang bị ẩn", "Post hidden");
    hint = tr(
      "Tin hiện không xuất hiện trong Khám phá.",
      "This post is not visible in Discover.",
    );
    tone = "red";
  } else if (report.self_recovered_at) {
    status = tr("Đã tự tìm thấy", "Found it myself");
    hint = tr(
      "Đã kết thúc tìm kiếm. Tin vẫn được giữ để bạn xem lại.",
      "Search ended. You can still revisit this post.",
    );
    tone = "emerald";
  } else if (report.status === "returned") {
    status = stateLabel(
      reportStatusKey(report.status, report.return_unverified),
    );
    hint = report.return_unverified
      ? tr(
          "Việc bàn giao chưa được xác minh.",
          "The handover could not be verified.",
        )
      : tr(
          "Mở tin để xem lại thông tin giao trả.",
          "Open the post to review the return.",
        );
    tone = report.return_unverified ? "amber" : "emerald";
  } else if (report.status === "archived") {
    status = tr("Đã gỡ tin", "Post taken down");
    hint = tr(
      "Tin không còn hiển thị trong Khám phá.",
      "This post no longer appears in Discover.",
    );
  } else if (claimId && claimState === "disputed") {
    status = tr("Có vấn đề về giao trả", "Return issue");
    hint = tr(
      "Mở hồ sơ để xem việc cần làm.",
      "Open the case to see what to do next.",
    );
    action = tr("Mở hồ sơ", "Open case");
    tone = "red";
  } else if (claimId && claimState === "approved") {
    status = tr("Đã duyệt kết nối", "Connection approved");
    hint = tr(
      "Mở kết nối để trao đổi hoặc xem lịch hẹn.",
      "Open the connection to chat or review the meeting.",
    );
    action = tr("Mở kết nối", "Open connection");
    tone = "emerald";
  } else if (claimId && activity?.awaiting_peer) {
    status = tr("Đang chờ bên kia phản hồi", "Waiting for a response");
    hint = tr(
      "Bạn đã gửi yêu cầu từ tin mất này.",
      "You sent a request linked to this lost post.",
    );
    action = tr("Xem yêu cầu đã gửi", "View sent request");
  } else if (claimId && activity?.pending_count) {
    status = tr(
      `${activity.pending_count} yêu cầu chờ bạn xem`,
      `${activity.pending_count} waiting for your review`,
    );
    hint = tr(
      "Kiểm tra thông tin riêng trước khi chấp thuận.",
      "Check the private details before accepting.",
    );
    action =
      activity.pending_count > 1
        ? tr("Xem yêu cầu đầu tiên", "Review first request")
        : tr("Xem yêu cầu", "Review request");
    tone = "amber";
  } else if (suggestions) {
    status = tr(
      `Có ${suggestions} tin gợi ý`,
      `${suggestions} suggested posts`,
    );
    hint = tr(
      "Gợi ý giúp bạn đối chiếu, chưa xác nhận đúng đồ.",
      "Suggestions are leads and do not confirm ownership.",
    );
    action = tr("Mở tin để xem gợi ý", "Open post to see suggestions");
    tone = "emerald";
  }

  function openReport() {
    router.push({ pathname: "/report/[id]", params: { id: report.id } });
  }

  return (
    <Card testID={`my-report-${report.id}`}>
      <View style={s.row}>
        <StatusBadge
          label={lost ? tr("Mất đồ", "Lost") : tr("Nhặt được", "Found")}
          tone="neutral"
          uppercase={false}
        />
        <StatusBadge label={status} tone={tone} uppercase={false} dot />
      </View>
      <Text accessibilityRole="header" aria-level={2} style={s.h2}>
        {report.title}
      </Text>
      <Text style={s.muted}>
        {categoryLabel(report.category)} · {report.area}
      </Text>
      <Text style={s.text}>{hint}</Text>
      <View style={s.row}>
        <Button
          title={action}
          accessibilityLabel={`${action}: ${report.title}`}
          minHeight={44}
          icon="arrowRight"
          secondary={tone === "neutral"}
          onPress={() =>
            claimId
              ? router.push({
                  pathname: "/claim/[id]",
                  params: { id: claimId },
                })
              : openReport()
          }
        />
        {claimId && (
          <Button
            title={tr("Mở tin", "View post")}
            accessibilityLabel={tr(
              `Mở tin: ${report.title}`,
              `View post: ${report.title}`,
            )}
            minHeight={44}
            secondary
            onPress={openReport}
          />
        )}
      </View>
    </Card>
  );
}
