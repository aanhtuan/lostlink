import { Text, View } from "react-native";
import { Icon, type IconName } from "./icons";
import { radius, space, useTheme } from "./theme";
import { Button, useI18n, useStyles } from "./ui";

export function ClaimNextStep({
  claimStatus,
  reportOpen,
  lostPost,
  ownsReport,
  holder,
  peerName,
  meeting,
  scheduleOpen,
  busy,
  onSchedule,
  onDirections,
}: {
  claimStatus: string;
  reportOpen: boolean;
  lostPost: boolean;
  ownsReport: boolean;
  holder: boolean;
  peerName: string;
  meeting: {
    status: string;
    proposedByMe: boolean;
    when: string;
    place: string;
    hasPin: boolean;
  } | null;
  scheduleOpen: boolean;
  busy: boolean;
  onSchedule: () => void;
  onDirections: () => void;
}) {
  const { tr } = useI18n();
  const { colors: c } = useTheme();
  const s = useStyles();
  let title: string;
  let detail: string;
  let icon: IconName = "checkCircle";
  let action: { title: string; icon: IconName; run: () => void } | undefined;

  if (claimStatus === "completed") {
    title = tr("Người giao đã xác nhận", "The holder confirmed handover");
    detail = holder
      ? tr(
          "Không cần làm gì thêm nếu việc giao trả đã xong.",
          "No further action is needed if the handover is complete.",
        )
      : tr(
          "Nếu bạn chưa nhận được đồ, hãy dùng mục Báo cáo vấn đề bàn giao bên dưới.",
          "If you did not receive the item, use the handover issue form below.",
        );
  } else if (claimStatus === "disputed") {
    icon = "alertTriangle";
    title = tr(
      "Quản trị viên đang xem xét",
      "An administrator is reviewing the issue",
    );
    detail = tr(
      "Theo dõi hồ sơ bên dưới và gửi giải trình khi được yêu cầu.",
      "Follow the case below and add your response when requested.",
    );
  } else if (claimStatus === "rejected" || claimStatus === "withdrawn") {
    icon = "close";
    title =
      claimStatus === "rejected"
        ? tr("Yêu cầu đã bị từ chối", "The request was declined")
        : tr("Yêu cầu đã được rút", "The request was withdrawn");
    detail = tr("Yêu cầu này đã đóng.", "This request is closed.");
  } else if (!reportOpen) {
    icon = "alertTriangle";
    title = tr("Tin này không còn mở", "This report is no longer open");
    detail = tr(
      "Yêu cầu này không thể tiếp tục lúc này.",
      "This request cannot continue right now.",
    );
  } else if (claimStatus === "pending") {
    icon = "handshake";
    if (ownsReport) {
      title = lostPost
        ? tr("Bạn cần duyệt kết nối trả đồ", "Review the return request")
        : tr("Bạn cần duyệt yêu cầu nhận đồ", "Review the claim");
      detail = tr(
        "Đọc thông tin riêng bên dưới trước khi chấp thuận hoặc từ chối.",
        "Review the private details below before approving or declining.",
      );
    } else {
      title = lostPost
        ? tr(
            "Đang chờ người đăng tin duyệt",
            "Waiting for the report author to review",
          )
        : tr(
            "Đang chờ người giữ đồ duyệt",
            "Waiting for the item holder to review",
          );
      detail = tr(
        "Bạn sẽ nhận được thông báo khi có phản hồi. Chat mở sau khi yêu cầu được duyệt.",
        "We’ll notify you when they respond. Chat opens after approval.",
      );
    }
  } else if (claimStatus === "approved" && meeting?.status === "accepted") {
    icon = "pin";
    title = tr("Đã có lịch hẹn", "Appointment confirmed");
    detail = `${meeting.when} · ${meeting.place}\n${
      holder
        ? tr(
            "Bấm xác nhận đã giao sau khi đưa đồ tận tay.",
            "Confirm handover after you give them the item.",
          )
        : tr(
            "Đến điểm hẹn để nhận đồ. Người giao sẽ xác nhận sau khi bàn giao.",
            "Meet at the agreed location. The holder confirms after handing it over.",
          )
    }`;
    action = {
      title: meeting.hasPin
        ? tr("Xem ghim trên Google Maps", "View pin on Google Maps")
        : tr("Tìm địa chỉ trên Google Maps", "Find address on Google Maps"),
      icon: "pin",
      run: onDirections,
    };
  } else if (claimStatus === "approved" && meeting?.status === "proposed") {
    icon = "calendar";
    title = meeting.proposedByMe
      ? tr(
          `Đang chờ ${peerName} đồng ý lịch hẹn`,
          `Waiting for ${peerName} to accept the appointment`,
        )
      : tr("Bạn cần phản hồi lịch hẹn", "Respond to the proposed appointment");
    detail = meeting.proposedByMe
      ? tr(
          "Bạn sẽ nhận được thông báo khi có phản hồi.",
          "We’ll notify you when they respond.",
        )
      : tr(
          "Xem giờ, địa điểm bên dưới rồi đồng ý hoặc đề xuất lại.",
          "Review the time and place below, then accept or suggest another time.",
        );
  } else if (claimStatus === "approved") {
    icon = "calendar";
    title = tr("Hai bên có thể hẹn nhận đồ", "You can arrange the handover");
    detail = tr(
      "Trao đổi để chọn giờ và điểm gặp thuận tiện, rồi gửi lịch hẹn.",
      "Agree on a time and place, then send an appointment.",
    );
    if (!scheduleOpen)
      action = {
        title: tr("Đề xuất lịch hẹn", "Propose an appointment"),
        icon: "calendar",
        run: onSchedule,
      };
  } else return null;

  return (
    <View
      testID="claim-next-step"
      style={{
        flexDirection: "row",
        alignItems: "flex-start",
        padding: space.md,
        gap: space.sm,
        borderWidth: 1,
        borderColor: c.emeraldBorder,
        borderRadius: radius.control,
        backgroundColor: c.emeraldSoft,
      }}
    >
      <View style={{ paddingTop: 2 }}>
        <Icon name={icon} size={19} color={c.emerald} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: space.xs }}>
        <View accessibilityLiveRegion="polite" style={{ gap: space.xs }}>
          <Text accessibilityRole="header" aria-level={2} style={s.h2}>
            {title}
          </Text>
          <Text style={s.muted}>{detail}</Text>
        </View>
        {action && (
          <View style={[s.row, { marginTop: space.xs }]}>
            <Button
              title={action.title}
              icon={action.icon}
              onPress={action.run}
              disabled={busy}
              minHeight={44}
            />
          </View>
        )}
      </View>
    </View>
  );
}
