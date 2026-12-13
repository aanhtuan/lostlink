import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AppState, Platform, StyleSheet, Text, View } from "react-native";
import { supabase } from "./client";
import { useI18n } from "./i18n";
import { useSession } from "./session";

const Context = createContext({ count: 0, refresh: () => {} });
export const unreadNotificationDescriptionId = "unread-notification-count";
let channelSequence = 0;

export const useUnreadNotifications = () => useContext(Context);

export function unreadNotificationText(
  count: number,
  tr: (vi: string, en: string) => string,
) {
  return tr(
    `${count} thông báo chưa đọc`,
    `${count} unread ${count === 1 ? "notification" : "notifications"}`,
  );
}

export function UnreadNotificationsProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { session } = useSession();
  const { tr } = useI18n();
  const userId = session?.user.id;
  const [unread, setUnread] = useState<{ userId: string; count: number }>();
  const refreshRef = useRef<(() => void) | null>(null);
  const refresh = useCallback(() => refreshRef.current?.(), []);

  useEffect(() => {
    if (!userId) return;
    const recipient = userId;
    let active = true;
    let latest = 0;

    async function updateCount() {
      const request = ++latest;
      const { count, error } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("recipient", recipient)
        .eq("is_read", false);

      if (active && request === latest && !error && count !== null)
        setUnread((previous) =>
          previous?.userId === recipient && previous.count === count
            ? previous
            : { userId: recipient, count },
        );
    }

    function requestRefresh() {
      void updateCount().catch(() => {});
    }

    refreshRef.current = requestRefresh;
    const requestFilter = {
      schema: "public",
      table: "notifications",
      filter: `recipient=eq.${userId}`,
    };
    const channel = supabase
      .channel(`unread-notifications:${userId}:${++channelSequence}`)
      .on(
        "postgres_changes",
        { event: "INSERT", ...requestFilter },
        requestRefresh,
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", ...requestFilter },
        requestRefresh,
      )
      .on("system", {}, ({ extension, status }) => {
        // The channel can join before Postgres starts streaming changes.
        if (extension === "postgres_changes" && status === "ok")
          requestRefresh();
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") requestRefresh();
      });

    const listener = AppState.addEventListener("change", (status) => {
      if (status === "active") requestRefresh();
    });
    requestRefresh();
    return () => {
      active = false;
      refreshRef.current = null;
      listener.remove();
      void supabase.removeChannel(channel);
    };
  }, [userId]);

  const current = unread?.userId === userId ? unread : undefined;
  const count = current?.count ?? 0;

  return (
    <Context.Provider value={{ count, refresh }}>
      {children}
      {Platform.OS === "web" && userId && (
        <View
          nativeID={unreadNotificationDescriptionId}
          role="status"
          style={styles.announcement}
        >
          <Text>{current ? unreadNotificationText(count, tr) : ""}</Text>
        </View>
      )}
    </Context.Provider>
  );
}

const styles = StyleSheet.create({
  announcement: {
    position: "absolute",
    left: -10000,
    top: 0,
    width: 1,
    height: 1,
    overflow: "hidden",
  },
});
