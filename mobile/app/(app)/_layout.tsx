import { Ionicons } from "@expo/vector-icons";
import { DrawerContentScrollView } from "@react-navigation/drawer";
import { Drawer } from "expo-router/drawer";
import { usePathname, useRouter } from "expo-router";
import { useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../../src/auth/AuthContext";
import { t } from "../../src/i18n";
import { NAV_ICONS, visibleNav } from "../../src/navigation/nav";
import { useTheme } from "../../src/theme/ThemeContext";
import { NotificationsProvider } from "../../src/notifications/NotificationsContext";
import { ArrivalPrompt } from "../../src/ui/ArrivalPrompt";
import { BrandMark } from "../../src/ui/BrandMark";
import { HeaderActions } from "../../src/ui/HeaderActions";

function CustomDrawer(props: any) {
  const { user } = useAuth();
  const { colors, theme } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pathname = usePathname();
  const items = visibleNav(user);

  const activeBg = theme === "dark" ? "rgba(37,99,235,0.22)" : "#EFF6FF";
  const activeFg = theme === "dark" ? "#93C5FD" : "#1D4ED8";

  const styles = useMemo(
    () =>
      StyleSheet.create({
        drawerRoot: { flex: 1, backgroundColor: colors.card },
        drawerScroll: { paddingTop: 0, paddingBottom: 12 },
        brandBox: {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: 16,
          paddingTop: Math.max(insets.top, 12) + 8,
          paddingBottom: 14,
          borderBottomWidth: 1,
          borderBottomColor: colors.lineSubtle,
          marginBottom: 8,
        },
        item: {
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          marginHorizontal: 10,
          marginVertical: 2,
          paddingHorizontal: 12,
          paddingVertical: 11,
          borderRadius: 6,
        },
        itemLabel: { flex: 1, fontSize: 14, fontWeight: "500" },
        closeBtn: {
          padding: 6,
          borderRadius: 6,
        },
      }),
    [colors, insets.top],
  );

  return (
    <View style={styles.drawerRoot}>
      <DrawerContentScrollView {...props} contentContainerStyle={styles.drawerScroll}>
        <View style={styles.brandBox}>
          <BrandMark showLogo={false} />
          <Pressable
            style={styles.closeBtn}
            onPress={() => props.navigation.closeDrawer()}
            accessibilityLabel="Fechar menu"
            hitSlop={8}
          >
            <Ionicons name="chevron-back-outline" size={18} color={colors.muted} />
          </Pressable>
        </View>

        {items.map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/" || pathname === "/index"
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
          const tint = active ? activeFg : colors.muted;

          return (
            <Pressable
              key={item.href}
              style={[styles.item, active && { backgroundColor: activeBg }]}
              onPress={() => {
                router.push(item.href as never);
                props.navigation.closeDrawer();
              }}
            >
              <Ionicons name={NAV_ICONS[item.icon]} size={18} color={tint} />
              <Text style={[styles.itemLabel, { color: tint }]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </DrawerContentScrollView>
    </View>
  );
}

export default function AppDrawerLayout() {
  const { colors } = useTheme();

  return (
    <NotificationsProvider>
      <Drawer
        drawerContent={(props) => <CustomDrawer {...props} />}
        screenOptions={{
          headerStyle: {
            backgroundColor: colors.headerBg,
            borderBottomWidth: 1,
            borderBottomColor: colors.lineSubtle,
            elevation: 0,
            shadowOpacity: 0,
          },
          headerTintColor: colors.headerText,
          headerTitleStyle: { fontWeight: "700", color: colors.headerText },
          drawerItemStyle: { display: "none" },
          headerRight: () => <HeaderActions />,
        }}
      >
        <Drawer.Screen name="index" options={{ title: t.entregas }} />
        <Drawer.Screen name="atividades" options={{ title: t.minhasAtividades }} />
        <Drawer.Screen name="projetos" options={{ title: "Projetos" }} />
        <Drawer.Screen name="notificacoes" options={{ title: "Notificacoes" }} />
        <Drawer.Screen name="burndown" options={{ title: "Burndown" }} />
        <Drawer.Screen name="carga" options={{ title: "Carga" }} />
        <Drawer.Screen name="colaboradores" options={{ title: "Colaboradores" }} />
        <Drawer.Screen name="clientes" options={{ title: "Clientes" }} />
        <Drawer.Screen name="custos" options={{ title: "Custos" }} />
        <Drawer.Screen name="caixa" options={{ title: "Caixa" }} />
        <Drawer.Screen name="historico" options={{ title: t.historico }} />
        <Drawer.Screen name="configuracoes" options={{ title: "Configuração" }} />
      </Drawer>
      <ArrivalPrompt />
    </NotificationsProvider>
  );
}
