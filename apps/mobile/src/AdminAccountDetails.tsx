import { useEffect, useState, type ReactNode } from "react";
import { Text, View } from "react-native";
import { supabase, unwrap } from "./client";
import { FadeInView, SkeletonBox } from "./motion";
import { font, radius, space, useTheme } from "./theme";
import { Button, ErrorText, StatusBadge, useI18n, useStyles } from "./ui";

type RecentDecision = {
  id: string;
  action: "warning" | "claim_restriction" | "suspension";
  created_at: string;
  expires_at: string | null;
  revoked_at: string | null;
  appeal_status: string;
};

const decisionNames: Record<RecentDecision["action"], string> = {
  warning: "Cảnh cáo",
  claim_restriction: "Hạn chế tạo yêu cầu",
  suspension: "Đình chỉ hoạt động",
};

function decisionStatus(decision: RecentDecision, checkedAt: number) {
  if (decision.revoked_at)
    return { label: "Đã thu hồi", tone: "neutral" } as const;
  if (!decision.expires_at)
    return { label: "Đã ban hành", tone: "neutral" } as const;
  if (Date.parse(decision.expires_at) <= checkedAt)
    return { label: "Đã hết hạn", tone: "neutral" } as const;
  return { label: "Đang áp dụng", tone: "amber" } as const;
}

export function AdminAccountDetails({
  userId,
  createdAt,
  onOpenDecisions,
  children,
}: {
  userId: string;
  createdAt: string;
  onOpenDecisions: () => void;
  children?: ReactNode;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { dateLocale } = useI18n();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    attempt: number;
    checkedAt: number;
    decisions: RecentDecision[] | null;
  }>();

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const decisions = unwrap(
          await supabase
            .from("account_sanctions")
            .select("id,action,created_at,expires_at,revoked_at,appeal_status")
            .eq("user_id", userId)
            .order("created_at", { ascending: false })
            .order("id")
            .limit(5)
            .returns<RecentDecision[]>(),
        );
        if (active) setResult({ attempt, decisions, checkedAt: Date.now() });
      } catch {
        if (active) setResult({ attempt, decisions: null, checkedAt: 0 });
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [attempt, userId]);

  const date = (value: string) =>
    new Date(value).toLocaleDateString(dateLocale);
  const snapshot = result?.attempt === attempt ? result : undefined;

  return (
    <FadeInView
      duration={260}
      distance={6}
      style={{
        borderTopWidth: 1,
        borderColor: colors.line,
        paddingTop: space.md,
        gap: space.md,
      }}
    >
      <View
        style={{
          gap: 4,
          minWidth: 0,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.line,
          borderRadius: radius.sm,
          padding: space.md,
        }}
      >
        <Text accessibilityRole="header" aria-level={3} style={styles.label}>
          Hồ sơ tài khoản
        </Text>
        {createdAt && (
          <Text style={[styles.muted, { fontSize: 12.5 }]}>
            Ngày tham gia:{" "}
            <Text style={{ fontFamily: font.mono }}>{date(createdAt)}</Text>
          </Text>
        )}
        <Text
          selectable
          style={[styles.muted, { fontFamily: font.mono, fontSize: 12 }]}
        >
          Mã tài khoản: {userId}
        </Text>
      </View>
      <View style={{ gap: space.sm }}>
        <Text accessibilityRole="header" aria-level={4} style={styles.label}>
          Chế tài gần đây
        </Text>
        {!snapshot ? (
          <View accessibilityRole="status" style={{ gap: 6 }}>
            <SkeletonBox style={{ width: "60%", height: 14, borderRadius: 4 }} />
            <SkeletonBox style={{ width: "40%", height: 12, borderRadius: 4 }} />
          </View>
        ) : snapshot.decisions === null ? (
          <View style={{ gap: space.sm, alignItems: "flex-start" }}>
            <ErrorText error="Chưa tải được chế tài của tài khoản này." />
            <Button
              title="Thử tải lại chế tài"
              minHeight={44}
              secondary
              onPress={() => setAttempt((n) => n + 1)}
            />
          </View>
        ) : snapshot.decisions.length === 0 ? (
          <Text style={styles.muted}>
            Tài khoản này chưa có quyết định chế tài.
          </Text>
        ) : (
          snapshot.decisions.map((decision) => {
            const status = decisionStatus(decision, snapshot.checkedAt);
            return (
              <View
                key={decision.id}
                style={{
                  borderTopWidth: 1,
                  borderColor: colors.line,
                  paddingTop: space.sm,
                  gap: space.xs,
                }}
              >
                <View style={styles.row}>
                  <Text style={styles.label}>
                    {decisionNames[decision.action]}
                  </Text>
                  <StatusBadge {...status} uppercase={false} />
                  {decision.appeal_status === "pending" && (
                    <StatusBadge
                      label="Có khiếu nại chờ xét"
                      tone="amber"
                      uppercase={false}
                    />
                  )}
                </View>
                <Text style={styles.muted}>
                  Ban hành: {date(decision.created_at)}
                  {decision.expires_at
                    ? ` · Hết hạn: ${date(decision.expires_at)}`
                    : ""}
                </Text>
              </View>
            );
          })
        )}
        <View style={styles.row}>
          <Button
            title="Xem chế tài và khiếu nại"
            minHeight={44}
            icon="shield"
            secondary
            onPress={onOpenDecisions}
          />
        </View>
      </View>
      {children}
    </FadeInView>
  );
}
