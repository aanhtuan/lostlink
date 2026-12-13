import { useRef, useState } from "react";
import { Text, View, type StyleProp, type ViewStyle } from "react-native";
import * as Crypto from "expo-crypto";
import { rpc } from "./client";
import { Icon } from "./icons";
import { space, useTheme } from "./theme";
import { Button, ErrorText, Field, useAction, useI18n, useStyles } from "./ui";

export type ContactProposal = {
  id: string;
  proposer_id: string;
  kind: "phone" | "email";
  status: "proposed" | "accepted" | "declined" | "revoked";
  created_at: string;
  value: string | null;
};

export function ContactForm({
  claimId,
  onClose,
  onChange,
  style,
}: {
  claimId: string;
  onClose: () => void;
  onChange: () => Promise<void>;
  style: StyleProp<ViewStyle>;
}) {
  const { tr } = useI18n();
  const styles = useStyles();
  const [value, setValue] = useState("");
  const [invalid, setInvalid] = useState(false);
  const requestId = useRef<string | null>(null);
  const action = useAction();

  function send() {
    const trimmed = value.trim();
    const isPhone =
      /^[+0-9(). -]{8,32}$/.test(trimmed) &&
      /^\+?[0-9]{8,15}$/.test(trimmed.replace(/[(). -]/g, ""));
    const isEmail = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(trimmed);
    setInvalid(!isPhone && !isEmail);
    if (!isPhone && !isEmail) return;
    void action.run(async () => {
      requestId.current ??= Crypto.randomUUID();
      await rpc("propose_claim_contact", {
        p_claim_id: claimId,
        p_kind: isPhone ? "phone" : "email",
        p_value: trimmed,
        p_request_id: requestId.current,
      });
      await onChange();
      onClose();
    });
  }

  return (
    <View style={style} testID="contact-form">
      <Text accessibilityRole="header" aria-level={3} style={styles.h2}>
        {tr("Đề xuất chia sẻ liên lạc", "Offer your contact details")}
      </Text>
      <Text style={styles.muted}>
        {tr(
          "Chỉ nhập thông tin của bạn. Người kia chỉ xem được sau khi đồng ý. Bạn có thể thu hồi ngay trong chat.",
          "Enter your own details. The other person can see them after accepting. You can revoke access in chat.",
        )}
      </Text>
      <Field
        label={tr("Số điện thoại hoặc email", "Phone number or email")}
        value={value}
        onChangeText={(text) => {
          setValue(text);
          setInvalid(false);
          action.setError("");
          requestId.current = null;
        }}
        autoCapitalize="none"
        autoCorrect={false}
        editable={!action.busy}
        maxLength={254}
        style={{ minHeight: 48 }}
      />
      <ErrorText
        error={
          invalid
            ? tr(
                "Nhập số điện thoại hoặc email hợp lệ.",
                "Enter a valid phone number or email.",
              )
            : action.error
        }
      />
      <View style={styles.row}>
        <Button
          title={tr("Gửi đề xuất liên lạc", "Send contact proposal")}
          disabled={!value.trim()}
          loading={action.busy}
          onPress={send}
          minHeight={48}
        />
        <Button
          title={tr("Đóng", "Close")}
          secondary
          disabled={action.busy}
          onPress={onClose}
          minHeight={48}
        />
      </View>
    </View>
  );
}

export function ContactCard({
  proposal,
  own,
  peer,
  chatOpen,
  onChange,
  style,
}: {
  proposal: ContactProposal;
  own: boolean;
  peer: string;
  chatOpen: boolean;
  onChange: () => Promise<void>;
  style: StyleProp<ViewStyle>;
}) {
  const { tr } = useI18n();
  const { colors } = useTheme();
  const styles = useStyles();
  const action = useAction();
  const [pending, setPending] = useState<"accept" | "decline" | "revoke">();
  const kind =
    proposal.kind === "phone"
      ? tr("Số điện thoại", "Phone number")
      : tr("Email", "Email");
  const status = {
    proposed: own
      ? tr("Đang chờ đồng ý", "Waiting for acceptance")
      : tr("Chờ bạn phản hồi", "Waiting for you"),
    accepted: tr("Đã đồng ý chia sẻ", "Sharing accepted"),
    declined: tr("Đã từ chối", "Declined"),
    revoked: tr("Đã thu hồi", "Revoked"),
  }[proposal.status];
  const showValue = chatOpen && proposal.value;
  const canAnswer = chatOpen && !own && proposal.status === "proposed";
  const canRevoke =
    own && (proposal.status === "proposed" || proposal.status === "accepted");

  function answer(next: NonNullable<typeof pending>) {
    setPending(next);
    void action.run(async () => {
      await rpc("answer_claim_contact", {
        p_proposal_id: proposal.id,
        p_action: next,
      });
      await onChange();
    });
  }

  return (
    <View style={style} testID="contact-card">
      <View
        style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}
      >
        <Icon name="contact" color={colors.emerald} size={18} />
        <Text
          accessibilityRole="header"
          aria-level={3}
          style={[styles.h2, { flexShrink: 1 }]}
        >
          {tr("Đề xuất liên lạc", "Contact proposal")}
        </Text>
      </View>
      <Text style={styles.muted}>
        {own
          ? tr("Bạn đề xuất", "You proposed")
          : tr(`${peer} đề xuất`, `From ${peer}`)}{" "}
        · {kind}
      </Text>
      <Text
        style={styles.label}
        accessibilityLiveRegion="polite"
        aria-live="polite"
      >
        {status}
      </Text>
      {showValue ? (
        <Text style={styles.text} selectable>
          {proposal.value}
        </Text>
      ) : null}
      {canAnswer && (
        <Text style={styles.muted}>
          {tr(
            "Đồng ý để xem. Bạn không cần chia sẻ thông tin của mình.",
            "Accept to view their details. You don't need to share yours.",
          )}
        </Text>
      )}
      <ErrorText error={action.error} />
      {canAnswer && (
        <View style={styles.row}>
          <Button
            title={tr("Đồng ý xem", "Accept to view")}
            minHeight={48}
            loading={action.busy && pending === "accept"}
            disabled={action.busy}
            onPress={() => answer("accept")}
          />
          <Button
            title={tr("Từ chối đề xuất", "Decline offer")}
            minHeight={48}
            secondary
            loading={action.busy && pending === "decline"}
            disabled={action.busy}
            onPress={() => answer("decline")}
          />
        </View>
      )}
      {canRevoke && (
        <View style={styles.row}>
          <Button
            title={tr("Thu hồi đề xuất", "Revoke offer")}
            minHeight={48}
            secondary
            loading={action.busy && pending === "revoke"}
            onPress={() => answer("revoke")}
          />
        </View>
      )}
    </View>
  );
}
