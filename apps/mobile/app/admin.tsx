import { Redirect } from "expo-router";
import { Platform, Text } from "react-native";
import { AdminWorkspace } from "../src/AdminWorkspace";
import { configured } from "../src/client";
import { useSession } from "../src/session";
import { Gate, Page, useI18n, useStyles } from "../src/ui";

export default function Admin() {
  const styles = useStyles();
  const { tr } = useI18n();
  const { session, loading } = useSession();
  if (Platform.OS === "web" && configured && !loading && !session) {
    return <Redirect href="/auth" />;
  }
  return (
    <Page
      wide
      title={
        Platform.OS === "web" && session
          ? ""
          : tr("Quản trị LostLink", "LostLink Admin")
      }
    >
      <Gate>
        {Platform.OS === "web" ? (
          <AdminWorkspace key={session?.user.id} />
        ) : (
          <Text style={styles.text}>
            {tr(
              "Vui lòng mở trang quản trị bằng bản Web.",
              "Please open the admin console on Web.",
            )}
          </Text>
        )}
      </Gate>
    </Page>
  );
}
