import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Alert,
  Platform,
  RefreshControl,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/hooks/useColors";
import { useGetMyListings, useDeleteListing } from "@workspace/api-client-react";

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: string }> = {
  active:   { label: "Ativo",     color: "#22C55E", icon: "check-circle" },
  pending:  { label: "Pendente",  color: "#F59E0B", icon: "clock" },
  sold:     { label: "Vendido",   color: "#7C3AED", icon: "shopping-bag" },
  rejected: { label: "Reprovado", color: "#EF4444", icon: "x-circle" },
  expired:  { label: "Expirado",  color: "#6B7280", icon: "alert-circle" },
};

type FilterStatus = "all" | "active" | "pending" | "sold" | "rejected";

const FILTER_TABS: { key: FilterStatus; label: string }[] = [
  { key: "all",      label: "Todos" },
  { key: "active",   label: "Ativos" },
  { key: "pending",  label: "Pendentes" },
  { key: "sold",     label: "Vendidos" },
  { key: "rejected", label: "Reprovados" },
];

export default function MyListingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const paddingTop = insets.top + (Platform.OS === "web" ? 67 : 0);

  const [statusFilter, setStatusFilter] = useState<FilterStatus>("all");

  const { data, isLoading, refetch, isRefetching } = useGetMyListings({
    status: statusFilter !== "all" ? statusFilter : undefined,
    limit: 30,
  });

  const { mutate: deleteListing } = useDeleteListing({
    mutation: {
      onSuccess: () => {
        Alert.alert("Removido", "Anúncio removido com sucesso.");
        refetch();
      },
      onError: () => Alert.alert("Erro", "Não foi possível remover o anúncio."),
    },
  });

  const listings = data?.listings ?? [];

  function formatPrice(price: number): string {
    return `R$ ${price.toLocaleString("pt-BR")}`;
  }

  function handleDelete(id: string, title: string) {
    Alert.alert(
      "Remover anúncio",
      `Deseja remover "${title}" permanentemente?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Remover",
          style: "destructive",
          onPress: () => deleteListing({ id }),
        },
      ]
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: paddingTop + 12, borderBottomColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.backBtn, { backgroundColor: colors.secondary }]}
          onPress={() => router.back()}
        >
          <Feather name="arrow-left" size={20} color={colors.foreground} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>Meus Anúncios</Text>
        <TouchableOpacity
          style={[styles.createBtn, { backgroundColor: colors.primary }]}
          onPress={() => router.push("/listing/create" as any)}
        >
          <Feather name="plus" size={18} color="#fff" />
        </TouchableOpacity>
      </View>

      {/* Status filter tabs */}
      <View style={[styles.tabBar, { borderBottomColor: colors.border }]}>
        <FlatList
          data={FILTER_TABS}
          horizontal
          showsHorizontalScrollIndicator={false}
          keyExtractor={(t) => t.key}
          contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[
                styles.tab,
                {
                  backgroundColor: statusFilter === item.key ? colors.primary : colors.secondary,
                  borderColor: statusFilter === item.key ? colors.primary : colors.border,
                },
              ]}
              onPress={() => setStatusFilter(item.key)}
            >
              <Text
                style={[
                  styles.tabText,
                  { color: statusFilter === item.key ? "#fff" : colors.mutedForeground },
                ]}
              >
                {item.label}
              </Text>
            </TouchableOpacity>
          )}
        />
      </View>

      {/* Count */}
      {!isLoading && (
        <Text style={[styles.countText, { color: colors.mutedForeground }]}>
          {data?.total ?? listings.length} anúncio{listings.length !== 1 ? "s" : ""}
        </Text>
      )}

      {isLoading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />
      ) : listings.length === 0 ? (
        <View style={styles.emptyState}>
          <Feather name="shopping-bag" size={52} color={colors.mutedForeground} />
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
            {statusFilter === "all" ? "Nenhum anúncio ainda" : "Nenhum anúncio nesta categoria"}
          </Text>
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
            {statusFilter === "all"
              ? "Crie seu primeiro anúncio agora!"
              : "Tente outro filtro de status."}
          </Text>
          {statusFilter === "all" && (
            <TouchableOpacity
              style={[styles.emptyBtn, { backgroundColor: colors.primary }]}
              onPress={() => router.push("/listing/create" as any)}
            >
              <Feather name="plus" size={16} color="#fff" />
              <Text style={styles.emptyBtnText}>Criar anúncio</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <FlatList
          data={listings}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 32 }}
          refreshControl={
            <RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={colors.primary} />
          }
          renderItem={({ item }) => {
            const statusCfg = STATUS_CONFIG[item.status] ?? STATUS_CONFIG.pending;
            return (
              <TouchableOpacity
                style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
                onPress={() => router.push(`/listing/${item.id}` as any)}
                activeOpacity={0.85}
              >
                <View style={styles.cardInner}>
                  {/* Thumbnail */}
                  <View style={[styles.thumbnail, { backgroundColor: colors.secondary }]}>
                    {item.photos?.[0] ? (
                      <Image
                        source={{ uri: item.photos[0] }}
                        style={styles.thumbnailImg}
                        resizeMode="cover"
                      />
                    ) : (
                      <Feather name="image" size={22} color={colors.mutedForeground} />
                    )}
                  </View>

                  {/* Info */}
                  <View style={styles.cardInfo}>
                    <Text style={[styles.cardTitle, { color: colors.foreground }]} numberOfLines={2}>
                      {item.title}
                    </Text>
                    <Text style={[styles.cardPrice, { color: colors.primary }]}>
                      {formatPrice(item.price)}
                    </Text>
                    <View style={styles.cardMeta}>
                      <View style={[styles.statusBadge, { backgroundColor: `${statusCfg.color}22` }]}>
                        <Feather name={statusCfg.icon as "check-circle"} size={11} color={statusCfg.color} />
                        <Text style={[styles.statusText, { color: statusCfg.color }]}>
                          {statusCfg.label}
                        </Text>
                      </View>
                      {item.isFeatured && (
                        <View style={[styles.featuredTag, { backgroundColor: `${colors.accent}22` }]}>
                          <Feather name="zap" size={10} color={colors.accent} />
                          <Text style={[styles.featuredTagText, { color: colors.accent }]}>Destaque</Text>
                        </View>
                      )}
                    </View>
                    <Text style={[styles.cardDate, { color: colors.mutedForeground }]}>
                      {new Date(item.createdAt).toLocaleDateString("pt-BR", {
                        day: "2-digit", month: "short", year: "numeric",
                      })}
                    </Text>
                  </View>

                  {/* Actions */}
                  <View style={styles.cardActions}>
                    {item.status !== "sold" && (
                      <TouchableOpacity
                        style={[styles.iconBtn, { backgroundColor: colors.secondary }]}
                        onPress={() => router.push(`/listing/edit/${item.id}` as any)}
                      >
                        <Feather name="edit-2" size={15} color={colors.foreground} />
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      style={[styles.iconBtn, { backgroundColor: `${colors.destructive}15` }]}
                      onPress={() => handleDelete(item.id, item.title)}
                    >
                      <Feather name="trash-2" size={15} color={colors.destructive} />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Views & negotiations */}
                {(item.views !== undefined || item.negotiationsCount !== undefined) && (
                  <View style={[styles.statsRow, { borderTopColor: colors.border }]}>
                    {item.views !== undefined && (
                      <View style={styles.statItem}>
                        <Feather name="eye" size={12} color={colors.mutedForeground} />
                        <Text style={[styles.statText, { color: colors.mutedForeground }]}>
                          {item.views} visualizações
                        </Text>
                      </View>
                    )}
                    {item.negotiationsCount !== undefined && (
                      <View style={styles.statItem}>
                        <Feather name="message-circle" size={12} color={colors.mutedForeground} />
                        <Text style={[styles.statText, { color: colors.mutedForeground }]}>
                          {item.negotiationsCount} negociação{item.negotiationsCount !== 1 ? "ões" : ""}
                        </Text>
                      </View>
                    )}
                  </View>
                )}
              </TouchableOpacity>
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
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  backBtn: { width: 40, height: 40, borderRadius: 12, justifyContent: "center", alignItems: "center" },
  headerTitle: { flex: 1, fontSize: 18, fontFamily: "Syne_700Bold" },
  createBtn: { width: 40, height: 40, borderRadius: 12, justifyContent: "center", alignItems: "center" },
  tabBar: { paddingVertical: 10, borderBottomWidth: 1 },
  tab: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  tabText: { fontSize: 13, fontFamily: "DMSans_500Medium" },
  countText: { fontSize: 12, fontFamily: "DMSans_400Regular", paddingHorizontal: 16, paddingTop: 10 },
  emptyState: { flex: 1, justifyContent: "center", alignItems: "center", gap: 12, padding: 40 },
  emptyTitle: { fontSize: 18, fontFamily: "DMSans_600SemiBold", textAlign: "center" },
  emptyText: { fontSize: 14, fontFamily: "DMSans_400Regular", textAlign: "center" },
  emptyBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    gap: 6,
    marginTop: 4,
  },
  emptyBtnText: { fontSize: 15, fontFamily: "DMSans_600SemiBold", color: "#fff" },
  card: { borderRadius: 16, borderWidth: 1, overflow: "hidden" },
  cardInner: { flexDirection: "row", padding: 12, gap: 12 },
  thumbnail: { width: 80, height: 80, borderRadius: 10, justifyContent: "center", alignItems: "center", overflow: "hidden" },
  thumbnailImg: { width: "100%", height: "100%" },
  cardInfo: { flex: 1, gap: 4 },
  cardTitle: { fontSize: 14, fontFamily: "DMSans_600SemiBold", lineHeight: 20 },
  cardPrice: { fontSize: 16, fontFamily: "Syne_700Bold" },
  cardMeta: { flexDirection: "row", gap: 6, flexWrap: "wrap" },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusText: { fontSize: 11, fontFamily: "DMSans_600SemiBold" },
  featuredTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  featuredTagText: { fontSize: 11, fontFamily: "DMSans_500Medium" },
  cardDate: { fontSize: 11, fontFamily: "DMSans_400Regular" },
  cardActions: { gap: 8, justifyContent: "center" },
  iconBtn: { width: 34, height: 34, borderRadius: 10, justifyContent: "center", alignItems: "center" },
  statsRow: {
    flexDirection: "row",
    gap: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  statItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  statText: { fontSize: 11, fontFamily: "DMSans_400Regular" },
});
