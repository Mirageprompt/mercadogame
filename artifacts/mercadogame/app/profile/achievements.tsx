import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/contexts/AuthContext";
import { getApiUrl } from "@/lib/api-url";
import { useGetMyAchievements } from "@workspace/api-client-react";

interface XpEvent {
  id: string;
  eventType: string;
  xpAmount: number;
  createdAt: string;
  metadata?: string | null;
}

const BADGE_INFO: Record<string, { label: string; color: string; description: string }> = {
  none: { label: "Sem Selo", color: "#8892B0", description: "Complete negociações para ganhar selos." },
  bronze: { label: "Bronze", color: "#B45309", description: "5+ negociações concluídas como vendedor/comprador." },
  silver: { label: "Prata", color: "#C0C8E8", description: "20+ negociações com avaliação ≥ 4.0." },
  gold: { label: "Ouro", color: "#F59E0B", description: "50+ negociações com avaliação ≥ 4.5." },
  diamond: { label: "Diamante", color: "#A855F7", description: "100+ negociações com avaliação ≥ 4.8." },
  legendary: { label: "Lendário", color: "#7C3AED", description: "Membro top 1% da plataforma." },
};

const XP_LEVELS = [0, 100, 300, 600, 1000, 1500, 2200, 3000, 4000, 5500, 7500];

function getXpLevel(xp: number) {
  let level = 0;
  for (let i = 0; i < XP_LEVELS.length; i++) {
    if (xp >= (XP_LEVELS[i] ?? 0)) level = i;
  }
  const current = XP_LEVELS[level] ?? 0;
  const next = XP_LEVELS[level + 1] ?? current;
  const progress = next > current ? (xp - current) / (next - current) : 1;
  return { level: level + 1, progress, current, next };
}

function formatEventType(type: string): string {
  const map: Record<string, string> = {
    registration: "Conta criada",
    registration_verified: "Identidade verificada",
    first_sale: "Primeira venda",
    negotiation_completed: "Negociação concluída",
    review_received: "Avaliação recebida",
    login_streak_7: "Streak de 7 dias",
    login_streak_30: "Streak de 30 dias",
    referral_bonus: "Indicação bem-sucedida",
    premium_subscription: "Assinatura Premium",
  };
  return map[type] ?? type.replace(/_/g, " ");
}

export default function AchievementsScreen() {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const router = useRouter();
  const { user, token } = useAuth();

  const [xpHistory, setXpHistory] = useState<XpEvent[]>([]);
  const [loading, setLoading] = useState(true);

  const { data: achievementsData, isLoading: achievementsLoading } = useGetMyAchievements();

  const paddingTop = insets.top + (Platform.OS === "web" ? 16 : 0);
  const xpInfo = getXpLevel(user?.xp ?? 0);
  const sellerBadge = BADGE_INFO[user?.sellerBadge ?? "none"] ?? BADGE_INFO.none!;
  const buyerBadge = BADGE_INFO[user?.buyerBadge ?? "none"] ?? BADGE_INFO.none!;

  useEffect(() => {
    async function fetchHistory() {
      if (!user) return;
      try {
        const res = await fetch(`${getApiUrl()}/api/gamification/xp-history`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const json = await res.json() as { events?: XpEvent[] };
          setXpHistory(json.events ?? []);
        }
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    }
    fetchHistory();
  }, [user, token]);

  // Backend achievements (real DB data)
  const backendAchievements = achievementsData?.achievements ?? [];

  // Fallback client-side achievements (always shown if backend has none yet)
  const fallbackAchievements = [
    {
      id: "verified",
      iconName: "shield",
      name: "Identidade Verificada",
      description: "Conta verificada pela equipe MercadoGame",
      unlocked: user?.verificationStatus === "approved",
      unlockedAt: null,
    },
    {
      id: "first_sale",
      iconName: "shopping-bag",
      name: "Primeiro Passo",
      description: "Conclua sua primeira venda",
      unlocked: (user?.sellerNegotiationsCount ?? 0) > 0,
      unlockedAt: null,
    },
    {
      id: "seller_5",
      iconName: "trending-up",
      name: "Vendedor",
      description: "5 vendas concluídas",
      unlocked: (user?.sellerNegotiationsCount ?? 0) >= 5,
      unlockedAt: null,
    },
    {
      id: "buyer_5",
      iconName: "shopping-cart",
      name: "Comprador",
      description: "5 compras concluídas",
      unlocked: (user?.buyerNegotiationsCount ?? 0) >= 5,
      unlockedAt: null,
    },
    {
      id: "streak_7",
      iconName: "zap",
      name: "Dedicação",
      description: "7 dias consecutivos de acesso",
      unlocked: (user?.loginStreak ?? 0) >= 7,
      unlockedAt: null,
    },
    {
      id: "premium",
      iconName: "star",
      name: "Membro Premium",
      description: "Assine o plano Premium",
      unlocked: !!(user?.premiumUntil && new Date(user.premiumUntil) > new Date()),
      unlockedAt: null,
    },
    {
      id: "xp_500",
      iconName: "cpu",
      name: "Power User",
      description: "Acumule 500 XP",
      unlocked: (user?.xp ?? 0) >= 500,
      unlockedAt: null,
    },
  ];

  const ACHIEVEMENTS = backendAchievements.length > 0 ? backendAchievements : fallbackAchievements;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: paddingTop + 16, borderBottomColor: colors.border }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Feather name="arrow-left" size={22} color={colors.foreground} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>Conquistas</Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
      >
        {/* XP Card */}
        <View style={[styles.xpCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.xpTop}>
            <View>
              <Text style={[styles.levelLabel, { color: colors.mutedForeground }]}>Nível atual</Text>
              <Text style={[styles.levelNumber, { color: colors.accent }]}>Nível {xpInfo.level}</Text>
            </View>
            <View style={styles.xpRight}>
              <Text style={[styles.xpTotal, { color: colors.foreground }]}>
                {(user?.xp ?? 0).toLocaleString("pt-BR")} XP
              </Text>
              <Text style={[styles.xpNext, { color: colors.mutedForeground }]}>
                próximo: {xpInfo.next.toLocaleString("pt-BR")}
              </Text>
            </View>
          </View>

          <View style={[styles.xpBar, { backgroundColor: colors.secondary }]}>
            <View
              style={[
                styles.xpFill,
                { width: `${xpInfo.progress * 100}%`, backgroundColor: colors.accent },
              ]}
            />
          </View>

          <Text style={[styles.xpSub, { color: colors.mutedForeground }]}>
            {Math.round(xpInfo.progress * 100)}% até o Nível {xpInfo.level + 1}
          </Text>
        </View>

        {/* Badges */}
        <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Selos de Reputação</Text>
        <View style={styles.badgesRow}>
          {[
            { label: "Vendedor", badge: sellerBadge },
            { label: "Comprador", badge: buyerBadge },
          ].map(({ label, badge }) => (
            <View
              key={label}
              style={[styles.badgeCard, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <View style={[styles.badgeIcon, { backgroundColor: `${badge.color}20` }]}>
                <Feather name="award" size={28} color={badge.color} />
              </View>
              <Text style={[styles.badgeCardLabel, { color: colors.mutedForeground }]}>{label}</Text>
              <Text style={[styles.badgeCardName, { color: badge.color }]}>{badge.label}</Text>
              <Text style={[styles.badgeCardDesc, { color: colors.mutedForeground }]}>{badge.description}</Text>
            </View>
          ))}
        </View>

        {/* Achievements grid */}
        <View style={styles.achievementsSectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Conquistas</Text>
          {achievementsData && (
            <Text style={[styles.achievementsCount, { color: colors.mutedForeground }]}>
              {achievementsData.unlockedCount}/{achievementsData.totalCount}
            </Text>
          )}
        </View>
        {achievementsLoading ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 8 }} />
        ) : (
          <View style={styles.achievementsGrid}>
            {ACHIEVEMENTS.map((a) => {
              const iconName = (a.iconName ?? "award") as "award";
              return (
                <View
                  key={a.id}
                  style={[
                    styles.achievementCard,
                    {
                      backgroundColor: colors.card,
                      borderColor: a.unlocked ? `${colors.primary}60` : colors.border,
                      opacity: a.unlocked ? 1 : 0.5,
                    },
                  ]}
                >
                  <View style={[styles.achievementIcon, {
                    backgroundColor: a.unlocked ? `${colors.primary}20` : colors.secondary,
                  }]}>
                    <Feather name={iconName} size={22} color={a.unlocked ? colors.primary : colors.mutedForeground} />
                  </View>
                  <Text style={[styles.achievementLabel, { color: colors.foreground }]} numberOfLines={1}>
                    {a.name}
                  </Text>
                  <Text style={[styles.achievementDesc, { color: colors.mutedForeground }]} numberOfLines={2}>
                    {a.description}
                  </Text>
                  {a.unlocked && (
                    <View style={[styles.unlockedBadge, { backgroundColor: `${colors.success}20` }]}>
                      <Feather name="check" size={10} color={colors.success} />
                      <Text style={[styles.unlockedText, { color: colors.success }]}>Desbloqueada</Text>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}

        {/* XP History */}
        <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Histórico de XP</Text>
        {loading ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 12 }} />
        ) : xpHistory.length === 0 ? (
          <View style={[styles.emptyHistory, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.emptyHistoryText, { color: colors.mutedForeground }]}>
              Nenhum evento de XP registrado ainda.
            </Text>
          </View>
        ) : (
          <View style={[styles.historyList, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {xpHistory.slice(0, 20).map((event, index) => (
              <View key={event.id}>
                {index > 0 && <View style={[styles.divider, { backgroundColor: colors.border }]} />}
                <View style={styles.historyItem}>
                  <View style={[styles.historyDot, { backgroundColor: event.xpAmount > 0 ? colors.success : colors.mutedForeground }]} />
                  <View style={styles.historyContent}>
                    <Text style={[styles.historyLabel, { color: colors.foreground }]}>
                      {formatEventType(event.eventType)}
                    </Text>
                    <Text style={[styles.historyDate, { color: colors.mutedForeground }]}>
                      {new Date(event.createdAt).toLocaleDateString("pt-BR")}
                    </Text>
                  </View>
                  {event.xpAmount > 0 && (
                    <Text style={[styles.historyXp, { color: colors.accent }]}>
                      +{event.xpAmount} XP
                    </Text>
                  )}
                </View>
              </View>
            ))}
          </View>
        )}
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
    paddingBottom: 16,
    borderBottomWidth: 1,
    gap: 12,
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 18, fontFamily: "Syne_700Bold" },
  content: { padding: 16, gap: 16 },
  xpCard: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 12 },
  xpTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  levelLabel: { fontSize: 11, fontFamily: "DMSans_500Medium", textTransform: "uppercase", letterSpacing: 0.5 },
  levelNumber: { fontSize: 22, fontFamily: "Syne_700Bold" },
  xpRight: { alignItems: "flex-end", gap: 2 },
  xpTotal: { fontSize: 20, fontFamily: "Syne_700Bold" },
  xpNext: { fontSize: 11, fontFamily: "DMSans_400Regular" },
  xpBar: { height: 8, borderRadius: 4, overflow: "hidden" },
  xpFill: { height: "100%", borderRadius: 4 },
  xpSub: { fontSize: 12, fontFamily: "DMSans_400Regular" },
  sectionTitle: { fontSize: 16, fontFamily: "Syne_700Bold", marginTop: 4 },
  badgesRow: { flexDirection: "row", gap: 12 },
  badgeCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    alignItems: "center",
    gap: 6,
  },
  badgeIcon: { width: 52, height: 52, borderRadius: 26, justifyContent: "center", alignItems: "center" },
  badgeCardLabel: { fontSize: 11, fontFamily: "DMSans_400Regular", textTransform: "uppercase" },
  badgeCardName: { fontSize: 14, fontFamily: "Syne_700Bold" },
  badgeCardDesc: { fontSize: 10, fontFamily: "DMSans_400Regular", textAlign: "center", lineHeight: 14 },
  achievementsSectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  achievementsCount: { fontSize: 13, fontFamily: "DMSans_500Medium" },
  achievementsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  achievementCard: {
    width: "47%",
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 6,
    alignItems: "center",
  },
  achievementIcon: { width: 46, height: 46, borderRadius: 23, justifyContent: "center", alignItems: "center" },
  achievementLabel: { fontSize: 13, fontFamily: "Syne_700Bold", textAlign: "center" },
  achievementDesc: { fontSize: 10, fontFamily: "DMSans_400Regular", textAlign: "center", lineHeight: 14 },
  unlockedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  unlockedText: { fontSize: 10, fontFamily: "DMSans_500Medium" },
  historyList: { borderRadius: 14, borderWidth: 1, overflow: "hidden" },
  historyItem: { flexDirection: "row", alignItems: "center", padding: 14, gap: 12 },
  historyDot: { width: 8, height: 8, borderRadius: 4 },
  historyContent: { flex: 1, gap: 2 },
  historyLabel: { fontSize: 14, fontFamily: "DMSans_500Medium" },
  historyDate: { fontSize: 11, fontFamily: "DMSans_400Regular" },
  historyXp: { fontSize: 13, fontFamily: "Syne_700Bold" },
  divider: { height: 1, marginHorizontal: 14 },
  emptyHistory: { borderRadius: 14, borderWidth: 1, padding: 20, alignItems: "center" },
  emptyHistoryText: { fontSize: 13, fontFamily: "DMSans_400Regular" },
});
