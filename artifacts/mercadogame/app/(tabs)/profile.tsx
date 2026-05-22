import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  Platform,
  Clipboard,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/contexts/AuthContext";

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const router = useRouter();
  const { user, logout } = useAuth();

  const paddingBottom = insets.bottom + (Platform.OS === "web" ? 84 : 80);
  const paddingTop = insets.top + (Platform.OS === "web" ? 67 : 0);

  function getBadgeColor(badge: string): string {
    switch (badge) {
      case "legendary": return colors.badgeLegendary;
      case "diamond": return colors.badgeDiamond;
      case "gold": return colors.badgeGold;
      case "silver": return colors.badgeSilver;
      case "bronze": return colors.badgeBronze;
      default: return colors.mutedForeground;
    }
  }

  // Mirrors XP_LEVELS from api-server/src/lib/xp.ts
  const XP_LEVELS = [
    { name: "Iniciante", icon: "🌱", minXp: 0,    next: 300  },
    { name: "Vendedor",  icon: "🛒", minXp: 300,  next: 800  },
    { name: "Expert",   icon: "⭐", minXp: 800,  next: 2000 },
    { name: "Lendário", icon: "🏆", minXp: 2000, next: null },
  ] as const;

  function getXpInfo(xp: number) {
    let current: (typeof XP_LEVELS)[number] = XP_LEVELS[0]!;
    for (const lvl of XP_LEVELS) {
      if (xp >= lvl.minXp) current = lvl;
    }
    const progress =
      current.next != null
        ? Math.min(1, (xp - current.minXp) / (current.next - current.minXp))
        : 1;
    return { name: current.name, icon: current.icon, progress, nextXp: current.next };
  }

  const xpInfo = getXpInfo(user?.xp ?? 0);
  const isPremium = user?.premiumUntil ? new Date(user.premiumUntil) > new Date() : false;

  const menuItems = [
    { icon: "shopping-bag", label: "Meus anúncios", onPress: () => router.push("/my-listings" as never) },
    { icon: "repeat", label: "Minhas negociações", onPress: () => router.push("/negotiations" as never) },
    { icon: "star", label: "Avaliações recebidas", onPress: () => router.push("/profile/reviews" as never) },
    { icon: "zap", label: "XP e missões", onPress: () => router.push("/missions" as never) },
    { icon: "award", label: "Conquistas", onPress: () => router.push("/profile/achievements" as never) },
    { icon: "inbox", label: "Meus itens na Garagem", onPress: () => router.push("/consignment" as never) },
    { icon: "star" as "star", label: "Assinatura Premium", onPress: () => router.push("/premium" as never), highlight: true },
    { icon: "settings", label: "Configurações", onPress: () => router.push("/profile/edit" as never) },
  ];

  function handleCopyReferral() {
    if (user?.referralCode) {
      Clipboard.setString(user.referralCode);
      Alert.alert("Copiado!", `Código ${user.referralCode} copiado para a área de transferência.`);
    }
  }

  async function handleLogout() {
    Alert.alert(
      "Sair",
      "Tem certeza que deseja sair da sua conta?",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Sair",
          style: "destructive",
          onPress: async () => {
            await logout();
            router.replace("/(auth)/welcome");
          },
        },
      ],
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={{ paddingBottom }}
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View
        style={[
          styles.header,
          {
            paddingTop: paddingTop + 16,
            backgroundColor: colors.background,
          },
        ]}
      >
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>Perfil</Text>

        <View style={{ flexDirection: "row", gap: 8 }}>
          <TouchableOpacity
            style={[styles.editBtn, { backgroundColor: colors.secondary }]}
            onPress={() => router.push("/profile/edit" as never)}
          >
            <Feather name="edit-2" size={14} color={colors.foreground} />
          </TouchableOpacity>

          {user?.role === "admin" && (
            <TouchableOpacity
              style={[styles.adminBtn, { backgroundColor: colors.destructive }]}
              onPress={() => router.push("/admin" as never)}
            >
              <Feather name="shield" size={14} color="#fff" />
              <Text style={styles.adminBtnText}>Admin</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* User card */}
      <View style={[styles.userCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {/* Avatar */}
        <View style={styles.avatarRow}>
          <View style={[styles.avatar, { backgroundColor: colors.secondary }]}>
            <Feather name="user" size={36} color={colors.mutedForeground} />
            {isPremium && (
              <View style={[styles.premiumBadge, { backgroundColor: colors.accent }]}>
                <Feather name="zap" size={10} color={colors.accentForeground} />
              </View>
            )}
          </View>

          <View style={styles.userInfo}>
            <Text style={[styles.userName, { color: colors.foreground }]}>{user?.name}</Text>
            <Text style={[styles.userPhone, { color: colors.mutedForeground }]}>{user?.phone}</Text>
            <View style={styles.badgeRow}>
              {user?.sellerBadge !== "none" && (
                <View style={[styles.badge, { backgroundColor: `${getBadgeColor(user!.sellerBadge)}20` }]}>
                  <Feather name="trending-up" size={10} color={getBadgeColor(user!.sellerBadge)} />
                  <Text style={[styles.badgeText, { color: getBadgeColor(user!.sellerBadge) }]}>
                    {user!.sellerBadge.toUpperCase()}
                  </Text>
                </View>
              )}
              <View style={[styles.badge, { backgroundColor: colors.secondary }]}>
                <Feather name="check-circle" size={10} color={colors.primary} />
                <Text style={[styles.badgeText, { color: colors.primary }]}>Verificado</Text>
              </View>
            </View>
          </View>
        </View>

        {/* XP Bar */}
        <View style={styles.xpSection}>
          <View style={styles.xpHeader}>
            <Text style={[styles.xpLabel, { color: colors.mutedForeground }]}>
              {xpInfo.icon} {xpInfo.name}
            </Text>
            <Text style={[styles.xpValue, { color: colors.accent }]}>
              {(user?.xp ?? 0).toLocaleString("pt-BR")} XP
            </Text>
          </View>
          <View style={[styles.xpBar, { backgroundColor: colors.secondary }]}>
            <View
              style={[
                styles.xpFill,
                { width: `${xpInfo.progress * 100}%`, backgroundColor: colors.accent },
              ]}
            />
          </View>
          <Text style={[styles.xpNext, { color: colors.mutedForeground }]}>
            {xpInfo.nextXp != null
              ? `Próximo nível: ${xpInfo.nextXp.toLocaleString("pt-BR")} XP`
              : "Nível máximo atingido! 🏆"}
          </Text>
        </View>

        {/* Stats row */}
        <View style={[styles.statsRow, { borderTopColor: colors.border }]}>
          {[
            { label: "Vendas", value: user?.sellerNegotiationsCount ?? 0 },
            { label: "Compras", value: user?.buyerNegotiationsCount ?? 0 },
            { label: "Streak", value: `${user?.loginStreak ?? 0}d` },
          ].map((stat) => (
            <View key={stat.label} style={styles.stat}>
              <Text style={[styles.statValue, { color: colors.foreground }]}>{stat.value}</Text>
              <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>{stat.label}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* Referral code */}
      <TouchableOpacity
        style={[styles.referralCard, { backgroundColor: `${colors.primary}15`, borderColor: `${colors.primary}30` }]}
        onPress={handleCopyReferral}
        activeOpacity={0.7}
      >
        <Feather name="gift" size={18} color={colors.primary} />
        <View style={styles.referralInfo}>
          <Text style={[styles.referralLabel, { color: colors.mutedForeground }]}>Código de indicação</Text>
          <Text style={[styles.referralCode, { color: colors.primary }]}>{user?.referralCode}</Text>
        </View>
        <Feather name="copy" size={16} color={colors.primary} />
      </TouchableOpacity>

      {/* Menu */}
      <View style={[styles.menu, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {menuItems.map((item, index) => (
          <TouchableOpacity
            key={item.label}
            style={[
              styles.menuItem,
              {
                borderBottomColor: colors.border,
                borderBottomWidth: index < menuItems.length - 1 ? 1 : 0,
              },
            ]}
            onPress={item.onPress}
          >
            <View style={[styles.menuIcon, { backgroundColor: item.highlight ? `${colors.accent}20` : colors.secondary }]}>
              <Feather
                name={item.icon as "shopping-bag"}
                size={18}
                color={item.highlight ? colors.accent : colors.foreground}
              />
            </View>
            <Text style={[styles.menuLabel, { color: item.highlight ? colors.accent : colors.foreground }]}>
              {item.label}
            </Text>
            <Feather name="chevron-right" size={16} color={colors.mutedForeground} />
          </TouchableOpacity>
        ))}
      </View>

      {/* Logout */}
      <TouchableOpacity
        style={[styles.logoutBtn, { borderColor: colors.border }]}
        onPress={handleLogout}
      >
        <Feather name="log-out" size={18} color={colors.destructive} />
        <Text style={[styles.logoutText, { color: colors.destructive }]}>Sair da conta</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  headerTitle: { fontSize: 24, fontFamily: "Syne_700Bold" },
  editBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  adminBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 4,
  },
  adminBtnText: { fontSize: 12, fontFamily: "DMSans_600SemiBold", color: "#fff" },
  userCard: {
    marginHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
    marginBottom: 12,
  },
  avatarRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    gap: 14,
  },
  avatar: {
    width: 70,
    height: 70,
    borderRadius: 35,
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
  },
  premiumBadge: {
    position: "absolute",
    bottom: 2,
    right: 2,
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  userInfo: { flex: 1, gap: 4 },
  userName: { fontSize: 18, fontFamily: "Syne_700Bold" },
  userPhone: { fontSize: 13, fontFamily: "DMSans_400Regular" },
  badgeRow: { flexDirection: "row", gap: 6, flexWrap: "wrap" },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    gap: 4,
  },
  badgeText: { fontSize: 10, fontFamily: "Syne_700Bold" },
  xpSection: { paddingHorizontal: 16, paddingBottom: 12, gap: 6 },
  xpHeader: { flexDirection: "row", justifyContent: "space-between" },
  xpLabel: { fontSize: 12, fontFamily: "DMSans_500Medium" },
  xpValue: { fontSize: 12, fontFamily: "Syne_700Bold" },
  xpBar: { height: 6, borderRadius: 3, overflow: "hidden" },
  xpFill: { height: "100%", borderRadius: 3 },
  xpNext: { fontSize: 11, fontFamily: "DMSans_400Regular" },
  statsRow: {
    flexDirection: "row",
    borderTopWidth: 1,
    paddingVertical: 12,
  },
  stat: { flex: 1, alignItems: "center", gap: 2 },
  statValue: { fontSize: 18, fontFamily: "Syne_700Bold" },
  statLabel: { fontSize: 11, fontFamily: "DMSans_400Regular" },
  referralCard: {
    marginHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 12,
  },
  referralInfo: { flex: 1 },
  referralLabel: { fontSize: 11, fontFamily: "DMSans_400Regular" },
  referralCode: { fontSize: 16, fontFamily: "Syne_700Bold", letterSpacing: 2 },
  menu: {
    marginHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
    marginBottom: 12,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    gap: 12,
  },
  menuIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  menuLabel: { flex: 1, fontSize: 15, fontFamily: "DMSans_400Regular" },
  logoutBtn: {
    marginHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  logoutText: { fontSize: 15, fontFamily: "DMSans_500Medium" },
});
