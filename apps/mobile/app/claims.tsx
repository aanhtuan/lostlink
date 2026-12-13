import { useCallback, useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Link, useFocusEffect } from "expo-router";
import { claimStatusKey, supabase, unwrap, type Claim } from "../src/client";
import { breakpoints, font, space, useTheme } from "../src/theme";
import { Icon } from "../src/icons";
import { FadeInView } from "../src/motion";
import {
  Card,
  EmptyState,
  ErrorText,
  Gate,
  Page,
  StatusBadge,
  useAction,
  useI18n,
  useStyles,
} from "../src/ui";

export default function Claims() {
  const { tr } = useI18n();
  return (
    <Page
      title={tr("Yêu cầu và giao trả", "Claims & Handover")}
      subtitle={tr(
        "Theo dõi kết nối nhận hoặc trả đồ, trao đổi và các lịch hẹn của bạn.",
        "Track your return connections, private messages, and handover appointments.",
      )}
    >
      <Gate>
        <List />
      </Gate>
    </Page>
  );
}

function statusTone(status: string): "primary" | "amber" | "red" | "neutral" {
  if (status === "approved" || status === "completed") return "primary";
  if (status === "pending") return "amber";
  if (status === "disputed" || status === "rejected") return "red";
  return "neutral";
}

function ClaimCardItem({ claim }: { claim: Claim }) {
  const { colors } = useTheme();
  const { tr, stateLabel } = useI18n();
  const s = useStyles();
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);

  return (
    <Link
      href={{ pathname: "/claim/[id]", params: { id: claim.id } }}
      asChild
    >
      <Pressable
        accessibilityRole="link"
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={StyleSheet.flatten([
          s.card,
          {
            padding: space.lg,
            gap: space.md,
            backgroundColor: pressed ? colors.surface : colors.card,
          },
          hovered &&
            Platform.OS === "web" && {
              borderColor: colors.inputLine,
              backgroundColor: colors.surface,
            },
        ])}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: space.sm,
          }}
        >
          <StatusBadge
            label={stateLabel(claimStatusKey(claim))}
            tone={
              claim.handover_review_state === "pending" ||
              claim.handover_review_state === "unverified"
                ? "amber"
                : statusTone(claim.status)
            }
            dot
          />
          <View
            style={hovered ? { transform: [{ translateX: 3 }] } : undefined}
          >
            <Icon
              name="chevronRight"
              size={18}
              color={hovered ? colors.ink : colors.muted}
            />
          </View>
        </View>
        <View style={{ gap: 4 }}>
          <Text
            accessibilityRole="header"
            aria-level={2}
            style={[s.h2, { fontSize: 16.5, color: colors.ink }]}
          >
            {tr("Yêu cầu", "Claim")}{" "}
            <Text style={{ fontFamily: font.mono, fontSize: 15 }}>
              #{claim.id.slice(0, 8)}
            </Text>
          </Text>
          <Text style={s.muted}>
            {tr(
              "Mở để xem bằng chứng, trao đổi và lịch hẹn giao trả →",
              "Open to view proof, conversation, and handover schedule →",
            )}
          </Text>
        </View>
      </Pressable>
    </Link>
  );
}

function List() {
  const { width } = useWindowDimensions();
  const { tr } = useI18n();
  const twoCol = width >= breakpoints.tablet;
  const [rows, setRows] = useState<Claim[]>([]);
  const a = useAction();

  useFocusEffect(
    useCallback(() => {
      a.run(async () =>
        setRows(
          unwrap(
            await supabase
              .from("claims")
              .select("*")
              .order("created_at", { ascending: false }),
          ),
        ),
      );
    }, []),
  );

  return (
    <>
      <ErrorText error={a.error} />
      {!rows.length && (
        <Card>
          <EmptyState
            icon="handshake"
            title={tr(
              "Chưa có kết nối nhận hoặc trả đồ",
              "No return connections yet",
            )}
            description={tr(
              "Các yêu cầu bạn gửi hoặc nhận sẽ xuất hiện tại đây.",
              "Claims you submit or receive will appear here.",
            )}
          />
        </Card>
      )}
      <View
        style={{
          flexDirection: twoCol ? "row" : "column",
          flexWrap: "wrap",
          gap: space.lg,
        }}
      >
        {rows.map((c, index) => (
          <FadeInView
            key={c.id}
            delay={Math.min(index * 40, 240)}
            duration={280}
            style={{ width: twoCol ? "48.6%" : "100%" }}
          >
            <ClaimCardItem claim={c} />
          </FadeInView>
        ))}
      </View>
    </>
  );
}
