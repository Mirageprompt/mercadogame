import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/contexts/AuthContext";
import { getApiUrl } from "@/lib/api-url";

interface Review {
  id: string;
  negotiationId: string;
  reviewerId: string;
  reviewedId: string;
  role: "buyer" | "seller";
  rating: number;
  comment: string | null;
  reviewerName: string;
  createdAt: string;
}

interface ReviewsResponse {
  reviews: Review[];
  total: number;
  page: number;
  totalPages: number;
  averageRating: number | null;
}

function StarRating({ rating, size = 14 }: { rating: number; size?: number }) {
  const colors = useColors();
  return (
    <View style={{ flexDirection: "row", gap: 2 }}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Feather
          key={star}
          name="star"
          size={size}
          color={star <= rating ? colors.warning : colors.border}
        />
      ))}
    </View>
  );
}

function ReviewCard({ review }: { review: Review }) {
  const colors = useColors();
  const date = new Date(review.createdAt).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.cardHeader}>
        <View style={[styles.avatarSmall, { backgroundColor: colors.secondary }]}>
          <Feather name="user" size={16} color={colors.mutedForeground} />
        </View>
        <View style={styles.cardMeta}>
          <Text style={[styles.reviewerName, { color: colors.foreground }]}>{review.reviewerName}</Text>
          <Text style={[styles.reviewDate, { color: colors.mutedForeground }]}>{date}</Text>
        </View>
        <View style={[styles.roleBadge, {
          backgroundColor: review.role === "buyer" ? `${colors.primary}20` : `${colors.success}20`,
        }]}>
          <Text style={[styles.roleText, {
            color: review.role === "buyer" ? colors.primary : colors.success,
          }]}>
            {review.role === "buyer" ? "Como vendedor" : "Como comprador"}
          </Text>
        </View>
      </View>

      <StarRating rating={review.rating} />

      {review.comment ? (
        <Text style={[styles.comment, { color: colors.foreground }]}>"{review.comment}"</Text>
      ) : null}
    </View>
  );
}

export default function ReviewsScreen() {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const router = useRouter();
  const { user, token } = useAuth();

  const [data, setData] = useState<ReviewsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState<"all" | "buyer" | "seller">("all");

  const paddingTop = insets.top + (Platform.OS === "web" ? 16 : 0);

  const fetchReviews = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const roleParam = roleFilter !== "all" ? `&role=${roleFilter}` : "";
      const res = await fetch(
        `${getApiUrl()}/api/users/${user.id}/reviews?limit=50${roleParam}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      if (res.ok) {
        const json = await res.json() as ReviewsResponse;
        setData(json);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [user, token, roleFilter]);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  const filters: { label: string; value: "all" | "buyer" | "seller" }[] = [
    { label: "Todas", value: "all" },
    { label: "Como vendedor", value: "buyer" },
    { label: "Como comprador", value: "seller" },
  ];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: paddingTop + 16, borderBottomColor: colors.border }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Feather name="arrow-left" size={22} color={colors.foreground} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>Avaliações recebidas</Text>
      </View>

      {/* Summary */}
      {data && data.averageRating !== null && (
        <View style={[styles.summary, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
          <Text style={[styles.avgNumber, { color: colors.foreground }]}>
            {data.averageRating.toFixed(1)}
          </Text>
          <StarRating rating={Math.round(data.averageRating)} size={18} />
          <Text style={[styles.avgLabel, { color: colors.mutedForeground }]}>
            {data.total} avaliações
          </Text>
        </View>
      )}

      {/* Filters */}
      <View style={[styles.filterRow, { borderBottomColor: colors.border }]}>
        {filters.map((f) => (
          <TouchableOpacity
            key={f.value}
            style={[
              styles.filterBtn,
              roleFilter === f.value && { backgroundColor: colors.primary, borderColor: colors.primary },
              roleFilter !== f.value && { borderColor: colors.border },
            ]}
            onPress={() => setRoleFilter(f.value)}
          >
            <Text style={[
              styles.filterText,
              { color: roleFilter === f.value ? "#fff" : colors.mutedForeground },
            ]}>
              {f.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator color={colors.primary} size="large" />
        </View>
      ) : (data?.reviews.length ?? 0) === 0 ? (
        <View style={styles.centered}>
          <Feather name="star" size={40} color={colors.border} />
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>Sem avaliações</Text>
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
            Suas avaliações aparecerão aqui após negociações concluídas.
          </Text>
        </View>
      ) : (
        <FlatList
          data={data?.reviews ?? []}
          keyExtractor={(r) => r.id}
          renderItem={({ item }) => <ReviewCard review={item} />}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 20 }]}
          showsVerticalScrollIndicator={false}
        />
      )}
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
  summary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    gap: 12,
    borderBottomWidth: 1,
  },
  avgNumber: { fontSize: 32, fontFamily: "Syne_700Bold" },
  avgLabel: { fontSize: 13, fontFamily: "DMSans_400Regular" },
  filterRow: {
    flexDirection: "row",
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
    borderBottomWidth: 1,
  },
  filterBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
  },
  filterText: { fontSize: 12, fontFamily: "DMSans_500Medium" },
  centered: { flex: 1, justifyContent: "center", alignItems: "center", gap: 12, padding: 32 },
  emptyTitle: { fontSize: 18, fontFamily: "Syne_700Bold" },
  emptyText: { fontSize: 14, fontFamily: "DMSans_400Regular", textAlign: "center", lineHeight: 20 },
  list: { padding: 16, gap: 12 },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  avatarSmall: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  cardMeta: { flex: 1, gap: 2 },
  reviewerName: { fontSize: 14, fontFamily: "DMSans_600SemiBold" },
  reviewDate: { fontSize: 11, fontFamily: "DMSans_400Regular" },
  roleBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  roleText: { fontSize: 10, fontFamily: "Syne_700Bold" },
  comment: { fontSize: 14, fontFamily: "DMSans_400Regular", lineHeight: 20, fontStyle: "italic" },
});
