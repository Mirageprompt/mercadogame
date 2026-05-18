import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Platform,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/hooks/useColors";
import { useGetRankings } from "@workspace/api-client-react";

type RankCategory = "xp" | "volume" | "seller" | "buyer" | "trust";

const RANK_CATEGORIES: { key: RankCategory; label: string; icon: string }[] = [
  { key: "xp", label: "XP", icon: "zap" },
  { key: "seller", label: "Vendedores", icon: "trending-up" },
  { key: "buyer", label: "Compradores", icon: "shopping-cart" },
  { key: "trust", label: "Confiança", icon: "star" },
];

const MEDAL_COLORS = ["#FFD700", "#C0C0C0", "#CD7F32"];

export default function RankingScreen() {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const [category, setCategory] = useState<RankCategory>("xp");

  const { data, isLoading, refetch } = useGetRankings({ category, limit: 50 });

  const entries = data?.entries ?? [];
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

  function formatValue(value: number): string {
    if (category === "xp") return `${value.toLocaleString("pt-BR")} XP`;
    if (category === "trust") return `${value.toFixed(1)} ★`;
    return `${value} neg.`;
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View
        style={[
          styles.header,
          {
            paddingTop: paddingTop + 16,
            backgroundColor: colors.background,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <Text style={[styles.title, { color: colors.foreground }]}>Ranking</Text>

        {/* Category tabs */}
        <View style={styles.categoryTabs}>
          {RANK_CATEGORIES.map((cat) => (
            <TouchableOpacity
              key={cat.key}
              style={[
                styles.categoryTab,
                {
                  backgroundColor: category === cat.key ? colors.primary : colors.secondary,
                  borderColor: category === cat.key ? colors.primary : colors.border,
                },
              ]}
              onPress={() => setCategory(cat.key)}
            >
              <Feather
                name={cat.icon as "zap"}
                size={13}
                color={category === cat.key ? colors.primaryForeground : colors.mutedForeground}
              />
              <Text
                style={[
                  styles.categoryTabText,
                  { color: category === cat.key ? colors.primaryForeground : colors.mutedForeground },
                ]}
              >
                {cat.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {isLoading ? (
        <View style={styles.loader}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={entries}
          keyExtractor={(item) => item.userId}
          contentContainerStyle={[styles.listContent, { paddingBottom }]}
          onRefresh={refetch}
          refreshing={isLoading}
          renderItem={({ item }) => {
            const isMedal = item.position <= 3;
            const medalColor = MEDAL_COLORS[item.position - 1];

            return (
              <View
                style={[
                  styles.rankCard,
                  {
                    backgroundColor: isMedal ? `${medalColor}15` : colors.card,
                    borderColor: isMedal ? medalColor! : colors.border,
                  },
                ]}
              >
                {/* Position */}
                <View
                  style={[
                    styles.positionBadge,
                    { backgroundColor: isMedal ? medalColor : colors.secondary },
                  ]}
                >
                  {isMedal ? (
                    <Feather name="award" size={14} color={colors.background} />
                  ) : (
                    <Text style={[styles.positionNum, { color: colors.mutedForeground }]}>
                      {item.position}
                    </Text>
                  )}
                </View>

                {/* Avatar */}
                <View style={[styles.avatar, { backgroundColor: colors.secondary }]}>
                  <Feather name="user" size={18} color={colors.mutedForeground} />
                  {item.isPremium && (
                    <View style={[styles.premiumDot, { backgroundColor: colors.accent }]} />
                  )}
                </View>

                {/* Info */}
                <View style={styles.rankInfo}>
                  <Text style={[styles.rankName, { color: colors.foreground }]} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <View style={styles.rankBadges}>
                    {item.sellerBadge !== "none" && (
                      <View style={[styles.badgePill, { backgroundColor: `${getBadgeColor(item.sellerBadge)}20` }]}>
                        <Text style={[styles.badgePillText, { color: getBadgeColor(item.sellerBadge) }]}>
                          {item.sellerBadge.toUpperCase()}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>

                {/* Value */}
                <Text style={[styles.rankValue, { color: isMedal ? medalColor : colors.primary }]}>
                  {formatValue(item.value)}
                </Text>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  title: { fontSize: 24, fontFamily: "Syne_700Bold" },
  categoryTabs: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  categoryTab: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
    gap: 4,
  },
  categoryTabText: { fontSize: 12, fontFamily: "DMSans_500Medium" },
  loader: { flex: 1, justifyContent: "center", alignItems: "center" },
  listContent: { padding: 16, gap: 8 },
  rankCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 12,
  },
  positionBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
  },
  positionNum: { fontSize: 13, fontFamily: "Syne_700Bold" },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
  },
  premiumDot: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  rankInfo: { flex: 1, gap: 4 },
  rankName: { fontSize: 14, fontFamily: "DMSans_600SemiBold" },
  rankBadges: { flexDirection: "row", gap: 4 },
  badgePill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  badgePillText: { fontSize: 9, fontFamily: "Syne_700Bold" },
  rankValue: { fontSize: 13, fontFamily: "Syne_700Bold" },
});
