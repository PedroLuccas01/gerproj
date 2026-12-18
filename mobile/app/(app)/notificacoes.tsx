import { useMemo } from "react";
import { useRouter } from "expo-router";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNotificationsContext } from "../../src/notifications/NotificationsContext";
import type { ThemeColors } from "../../src/theme";
import { useTheme } from "../../src/theme/ThemeContext";
import { normalizeMobileHref } from "../../src/lib/system-notifications";

export default function NotificacoesScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const router = useRouter();
  const { items, count, loading, reload, markRead } = useNotificationsContext();

  return (
    <SafeAreaView style={styles.safe} edges={["bottom"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void reload()} />}
      >
        <Text style={styles.title}>Notificacoes</Text>

        {loading && items.length === 0 ? <ActivityIndicator color={colors.navy} /> : null}
        {!loading && items.length === 0 ? (
          <Text style={styles.empty}>Voce esta em dia.</Text>
        ) : null}

        {items.map((item) => (
          <Pressable
            key={item.id}
            style={styles.card}
            onPress={() => {
              void markRead(item.notificationId);
              router.push(normalizeMobileHref(item.href) as never);
            }}
          >
            <View
              style={[
                styles.dot,
                {
                  backgroundColor:
                    item.tone === "danger" ? "#FEE2E2" : item.tone === "warning" ? "#FEF3C7" : "#DBEAFE",
                },
              ]}
            />
            <View style={styles.body}>
              <Text style={styles.cardTitle}>{item.title}</Text>
              <Text style={styles.cardDesc}>{item.description}</Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.page },
  content: { padding: 16, paddingBottom: 40, gap: 10 },
  title: { fontSize: 24, fontWeight: "700", color: colors.navy },
  subtitle: { fontSize: 14, color: colors.muted },
  empty: { color: colors.muted, fontSize: 14, marginTop: 12 },
  card: {
    flexDirection: "row",
    gap: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    padding: 14,
  },
  dot: { width: 10, height: 10, borderRadius: 999, marginTop: 5 },
  body: { flex: 1, gap: 4 },
  cardTitle: { fontSize: 14, fontWeight: "700", color: colors.text },
  cardDesc: { fontSize: 12, color: colors.muted, lineHeight: 18 },
});
}
