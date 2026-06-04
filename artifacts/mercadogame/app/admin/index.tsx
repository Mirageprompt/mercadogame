import React from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Platform,
  ActivityIndicator,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/hooks/useColors";
import { useGetAdminStats, useGetVerificationQueue } from "@workspace/api-client-react";

export default function AdminScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const paddingTop = insets.top + (Platform.OS === "web" ? 67 : 0);

  const { data: stats, isLoading: statsLoading } = useGetAdminStats();
  const { data: queue, isLoading: queueLoading } = useGetVerificationQueue({ limit: 5 });

  const menuItems = [
    { icon: "users", label: "Gerenciar usuários", badge: stats?.pendingVerifications ?? 0, onPress: () => router.push("/admin/users" as any) },
    { icon: "shield", label: "Fila de verificação", badge: (queue?.users ?? []).length, onPress: () => router.push("/admin/verifications" as any) },
    { icon: "alert-triangle", label: "Disputas abertas", badge: stats?.openDisputes ?? 0, onPress: () => router.push("/admin/disputes" as any) },
    { icon: "tag", label: "Anúncios", badge: 0, onPress: () => router.push("/admin/listings" as any) },
    { icon: "shopping-bag", label: "Garagem (Admin)", badge: 0, onPress: () => router.push("/admin/garagem" as any) },
    { icon: "bar-chart-2", label: "Relatórios", badge: 0, onPress: () => router.push("/admin/reports" as any) },
  ];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: paddingTop + 12, borderBottomColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.backBtn, { backgroundColor: colors.secondary }]}
          onPress={() => router.back()}
        >
          <Feather name="arrow-left" size={20} color={colors.foreground} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>Painel Admin</Text>
        <View style={[styles.adminBadge, { backgroundColor: colors.destructive }]}>
          <Feather name="shield" size={12} color="#fff" />
          <Text style={styles.adminBadgeText}>ADMIN</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}>
        {/* Stats */}
        {statsLoading ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : (
          <View style={styles.statsGrid}>
            {[
              { label: "Usuários", value: stats?.totalUsers ?? 0, icon: "users", color: colors.primary },
              { label: "Premium", value: stats?.premiumUsers ?? 0, icon: "zap", color: colors.accent },
              { label: "Negociações", value: stats?.todayNegotiations ?? 0, icon: "repeat", color: colors.info },
              { label: "Disputas", value: stats?.openDisputes ?? 0, icon: "alert-triangle", color: colors.destructive },
            ].map((s) => (
              <View key={s.label} style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Feather name={s.icon as "users"} size={20} color={s.color} />
                <Text style={[styles.statValue, { color: colors.foreground }]}>{s.value}</Text>
                <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>{s.label}</Text>
              </View>
            ))}
          </View>
        )}

        {/* Menu */}
        <View style={[styles.menuCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {menuItems.map((item, i) => (
            <TouchableOpacity
              key={item.label}
              style={[styles.menuItem, { borderBottomWidth: i < menuItems.length - 1 ? 1 : 0, borderBottomColor: colors.border }]}
              onPress={item.onPress}
            >
              <View style={[styles.menuIcon, { backgroundColor: colors.secondary }]}>
                <Feather name={item.icon as "users"} size={18} color={colors.foreground} />
              </View>
              <Text style={[styles.menuLabel, { color: colors.foreground, flex: 1 }]}>{item.label}</Text>
              {item.badge > 0 && (
                <View style={[styles.badge, { backgroundColor: colors.destructive }]}>
                  <Text style={styles.badgeText}>{item.badge}</Text>
                </View>
              )}
              <Feather name="chevron-right" size={16} color={colors.mutedForeground} />
            </TouchableOpacity>
          ))}
        </View>

        {/* Revenue */}
        <View style={[styles.revenueCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.revenueTitle, { color: colors.foreground }]}>Receita da plataforma</Text>
          <Text style={[styles.revenueValue, { color: colors.primary }]}>
            R$ {(stats?.totalRevenue ?? 0).toLocaleString("pt-BR")}
          </Text>
          <Text style={[styles.revenueSub, { color: colors.mutedForeground }]}>
            Total acumulado
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  backBtn: { width: 40, height: 40, borderRadius: 12, justifyContent: "center", alignItems: "center" },
  headerTitle: { flex: 1, fontSize: 18, fontFamily: "DMSans_600SemiBold" },
  adminBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    gap: 4,
  },
  adminBadgeText: { fontSize: 10, fontFamily: "Syne_700Bold", color: "#fff" },
  statsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  statCard: {
    flex: 1,
    minWidth: "45%",
    alignItems: "center",
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    gap: 6,
  },
  statValue: { fontSize: 22, fontFamily: "Syne_700Bold" },
  statLabel: { fontSize: 12, fontFamily: "DMSans_400Regular" },
  menuCard: { borderRadius: 16, borderWidth: 1, overflow: "hidden" },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    gap: 12,
  },
  menuIcon: { width: 36, height: 36, borderRadius: 10, justifyContent: "center", alignItems: "center" },
  menuLabel: { fontSize: 15, fontFamily: "DMSans_400Regular" },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 6,
  },
  badgeText: { fontSize: 11, fontFamily: "Syne_700Bold", color: "#fff" },
  revenueCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    gap: 4,
  },
  revenueTitle: { fontSize: 14, fontFamily: "DMSans_600SemiBold" },
  revenueValue: { fontSize: 28, fontFamily: "Syne_700Bold" },
  revenueSub: { fontSize: 12, fontFamily: "DMSans_400Regular" },
});
