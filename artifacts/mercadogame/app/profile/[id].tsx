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
import { useRouter, useLocalSearchParams } from "expo-router";
import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/contexts/AuthContext";
import { getApiUrl } from "@/lib/api-url";

interface PublicUser {
  id: string;
  name: string;
  profilePhotoUrl?: string | null;
  verificationStatus: string;
  sellerBadge: string;
  buyerBadge: string;
  xp: number;
  sellerNegotiationsCount: number;
  buyerNegotiationsCount: number;
  sellerRatingAvg: number | null;
  buyerRatingAvg: number | null;
  isPremium: boolean;
  isOnline: boolean;
  createdAt: string;
}

interface Review {
  id: string;
  role: "buyer" | "seller";
  rating: number;
  comment: string | null;
  reviewerName: string;
  createdAt: string;
}

const BADGE_COLORS: Record<string, string> = {
  bronze: "#B45309",
  silver: "#C0C8E8",
  gold: "#F59E0B",
  diamond: "#A855F7",
  legendary: "#7C3AED",
};

function StarRating({ rating, size = 13 }: { rating: number; size?: number }) {
  const colors = useColors();
  return (
    <View style={{ flexDirection: "row", gap: 2 }}>
      {[1, 2, 3, 4, 5].map((s) => (
        <Feather key={s} name="star" size={size} color={s <= Math.round(rating) ? colors.warning : colors.border} />
      ))}
    </View>
  );
}

function getXpLevel(xp: number) {
  const levels = [0, 100, 300, 600, 1000, 1500, 2200, 3000, 4000, 5500, 7500];
  let level = 0;
  for (let i = 0; i < levels.length; i++) {
    if (xp >= (levels[i] ?? 0)) level = i;
  }
  return level + 1;
}

export default function PublicProfileScreen() {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const router = useRouter();
  const { token } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [user, setUser] = useState<PublicUser | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loadingUser, setLoadingUser] = useState(true);
  const [loadingReviews, setLoadingReviews] = useState(true);
  const [error, setError] = useState(false);

  const paddingTop = insets.top + (Platform.OS === "web" ? 16 : 0);

  useEffect(() => {
    if (!id) return;
    setLoadingUser(true);
    fetch(`${getApiUrl()}/api/users/${id}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((r) => {
        if (!r.ok) throw new Error("not found");
        return r.json() as Promise<PublicUser>;
      })
      .then(setUser)
      .catch(() => setError(true))
      .finally(() => setLoadingUser(false));

    setLoadingReviews(true);
    fetch(`${getApiUrl()}/api/users/${id}/reviews?limit=5`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((r) => r.ok ? r.json() as Promise<{ reviews: Review[] }> : { reviews: [] })
      .then((j) => setReviews(j.reviews))
      .catch(() => setReviews([]))
      .finally(() => setLoadingReviews(false));
  }, [id, token]);

  const badgeColor = BADGE_COLORS[user?.sellerBadge ?? ""] ?? colors.mutedForeground;
  const memberSince = user
    ? new Date(user.createdAt).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })
    : "";

  if (loadingUser) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.header, { paddingTop: paddingTop + 16, borderBottomColor: colors.border }]}>
          <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
            <Feather name="arrow-left" size={22} color={colors.foreground} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.foreground }]}>Perfil</Text>
        </View>
        <View style={styles.centered}>
          <ActivityIndicator color={colors.primary} size="large" />
        </View>
      </View>
    );
  }

  if (error || !user) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.header, { paddingTop: paddingTop + 16, borderBottomColor: colors.border }]}>
          <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
            <Feather name="arrow-left" size={22} color={colors.foreground} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.foreground }]}>Perfil</Text>
        </View>
        <View style={styles.centered}>
          <Feather name="user-x" size={40} color={colors.border} />
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>Usuário não encontrado</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: paddingTop + 16, borderBottomColor: colors.border }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Feather name="arrow-left" size={22} color={colors.foreground} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.foreground }]} numberOfLines={1}>
          {user.name}
        </Text>
        {user.isPremium && (
          <View style={[styles.premiumChip, { backgroundColor: `${colors.accent}20` }]}>
            <Feather name="zap" size={12} color={colors.accent} />
            <Text style={[styles.premiumChipText, { color: colors.accent }]}>Premium</Text>
          </View>
        )}
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
      >
        {/* Hero card */}
        <View style={[styles.heroCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {/* Avatar */}
          <View style={styles.avatarRow}>
            <View style={[styles.avatar, { backgroundColor: colors.secondary }]}>
              <Feather name="user" size={36} color={colors.mutedForeground} />
              {user.isPremium && (
                <View style={[styles.premiumDot, { backgroundColor: colors.accent }]}>
                  <Feather name="zap" size={9} color="#fff" />
                </View>
              )}
            </View>
            <View style={styles.userMeta}>
              <Text style={[styles.userName, { color: colors.foreground }]}>{user.name}</Text>
              <Text style={[styles.memberSince, { color: colors.mutedForeground }]}>
                Membro desde {memberSince}
              </Text>
              <View style={styles.badgesRow}>
                {user.verificationStatus === "approved" && (
                  <View style={[styles.chip, { backgroundColor: `${colors.success}20` }]}>
                    <Feather name="check-circle" size={10} color={colors.success} />
                    <Text style={[styles.chipText, { color: colors.success }]}>Verificado</Text>
                  </View>
                )}
                {user.sellerBadge !== "none" && (
                  <View style={[styles.chip, { backgroundColor: `${badgeColor}20` }]}>
                    <Feather name="award" size={10} color={badgeColor} />
                    <Text style={[styles.chipText, { color: badgeColor }]}>
                      {user.sellerBadge.toUpperCase()}
                    </Text>
                  </View>
                )}
              </View>
            </View>
          </View>

          {/* XP */}
          <View style={[styles.xpRow, { borderTopColor: colors.border }]}>
            <Feather name="zap" size={14} color={colors.accent} />
            <Text style={[styles.xpText, { color: colors.accent }]}>
              {user.xp.toLocaleString("pt-BR")} XP
            </Text>
            <Text style={[styles.xpLevel, { color: colors.mutedForeground }]}>
              · Nível {getXpLevel(user.xp)}
            </Text>
          </View>

          {/* Stats */}
          <View style={[styles.statsRow, { borderTopColor: colors.border }]}>
            {[
              { label: "Vendas", value: user.sellerNegotiationsCount },
              { label: "Compras", value: user.buyerNegotiationsCount },
              {
                label: "Avaliação",
                value: user.sellerRatingAvg !== null
                  ? `★ ${user.sellerRatingAvg.toFixed(1)}`
                  : "—",
              },
            ].map((stat) => (
              <View key={stat.label} style={styles.stat}>
                <Text style={[styles.statValue, { color: colors.foreground }]}>{stat.value}</Text>
                <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>{stat.label}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Rating breakdown */}
        {(user.sellerRatingAvg !== null || user.buyerRatingAvg !== null) && (
          <>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Reputação</Text>
            <View style={[styles.ratingCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              {user.sellerRatingAvg !== null && (
                <View style={styles.ratingRow}>
                  <Text style={[styles.ratingLabel, { color: colors.mutedForeground }]}>Como vendedor</Text>
                  <StarRating rating={user.sellerRatingAvg} />
                  <Text style={[styles.ratingNum, { color: colors.foreground }]}>
                    {user.sellerRatingAvg.toFixed(1)}
                  </Text>
                </View>
              )}
              {user.sellerRatingAvg !== null && user.buyerRatingAvg !== null && (
                <View style={[styles.divider, { backgroundColor: colors.border }]} />
              )}
              {user.buyerRatingAvg !== null && (
                <View style={styles.ratingRow}>
                  <Text style={[styles.ratingLabel, { color: colors.mutedForeground }]}>Como comprador</Text>
                  <StarRating rating={user.buyerRatingAvg} />
                  <Text style={[styles.ratingNum, { color: colors.foreground }]}>
                    {user.buyerRatingAvg.toFixed(1)}
                  </Text>
                </View>
              )}
            </View>
          </>
        )}

        {/* Recent reviews */}
        <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Avaliações recentes</Text>
        {loadingReviews ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 8 }} />
        ) : reviews.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.emptyCardText, { color: colors.mutedForeground }]}>
              Nenhuma avaliação ainda.
            </Text>
          </View>
        ) : (
          <View style={[styles.reviewsList, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {reviews.map((r, index) => (
              <View key={r.id}>
                {index > 0 && <View style={[styles.divider, { backgroundColor: colors.border }]} />}
                <View style={styles.reviewItem}>
                  <View style={styles.reviewTop}>
                    <Text style={[styles.reviewerName, { color: colors.foreground }]}>{r.reviewerName}</Text>
                    <StarRating rating={r.rating} />
                  </View>
                  {r.comment ? (
                    <Text style={[styles.reviewComment, { color: colors.mutedForeground }]} numberOfLines={2}>
                      "{r.comment}"
                    </Text>
                  ) : null}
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
    gap: 10,
  },
  backBtn: { padding: 4 },
  headerTitle: { flex: 1, fontSize: 18, fontFamily: "Syne_700Bold" },
  premiumChip: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  premiumChipText: { fontSize: 11, fontFamily: "DMSans_600SemiBold" },
  centered: { flex: 1, justifyContent: "center", alignItems: "center", gap: 12, padding: 32 },
  emptyTitle: { fontSize: 18, fontFamily: "Syne_700Bold" },
  content: { padding: 16, gap: 16 },
  heroCard: { borderRadius: 16, borderWidth: 1, overflow: "hidden" },
  avatarRow: { flexDirection: "row", alignItems: "center", padding: 16, gap: 14 },
  avatar: {
    width: 70, height: 70, borderRadius: 35,
    justifyContent: "center", alignItems: "center",
    position: "relative",
  },
  premiumDot: {
    position: "absolute", bottom: 2, right: 2,
    width: 20, height: 20, borderRadius: 10,
    justifyContent: "center", alignItems: "center",
  },
  userMeta: { flex: 1, gap: 4 },
  userName: { fontSize: 18, fontFamily: "Syne_700Bold" },
  memberSince: { fontSize: 12, fontFamily: "DMSans_400Regular" },
  badgesRow: { flexDirection: "row", gap: 6, flexWrap: "wrap", marginTop: 2 },
  chip: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6 },
  chipText: { fontSize: 10, fontFamily: "Syne_700Bold" },
  xpRow: { flexDirection: "row", alignItems: "center", gap: 6, borderTopWidth: 1, paddingHorizontal: 16, paddingVertical: 10 },
  xpText: { fontSize: 14, fontFamily: "Syne_700Bold" },
  xpLevel: { fontSize: 13, fontFamily: "DMSans_400Regular" },
  statsRow: { flexDirection: "row", borderTopWidth: 1, paddingVertical: 12 },
  stat: { flex: 1, alignItems: "center", gap: 2 },
  statValue: { fontSize: 18, fontFamily: "Syne_700Bold" },
  statLabel: { fontSize: 11, fontFamily: "DMSans_400Regular" },
  sectionTitle: { fontSize: 16, fontFamily: "Syne_700Bold", marginTop: 4 },
  ratingCard: { borderRadius: 14, borderWidth: 1, overflow: "hidden" },
  ratingRow: { flexDirection: "row", alignItems: "center", padding: 14, gap: 10 },
  ratingLabel: { flex: 1, fontSize: 13, fontFamily: "DMSans_400Regular" },
  ratingNum: { fontSize: 15, fontFamily: "Syne_700Bold", minWidth: 30, textAlign: "right" },
  divider: { height: 1, marginHorizontal: 14 },
  reviewsList: { borderRadius: 14, borderWidth: 1, overflow: "hidden" },
  reviewItem: { padding: 14, gap: 6 },
  reviewTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  reviewerName: { fontSize: 13, fontFamily: "DMSans_600SemiBold" },
  reviewComment: { fontSize: 13, fontFamily: "DMSans_400Regular", lineHeight: 18, fontStyle: "italic" },
  emptyCard: { borderRadius: 14, borderWidth: 1, padding: 20, alignItems: "center" },
  emptyCardText: { fontSize: 13, fontFamily: "DMSans_400Regular" },
});
