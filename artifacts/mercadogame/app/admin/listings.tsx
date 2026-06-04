import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  TextInput,
  Platform,
  RefreshControl,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/hooks/useColors";
import { useGetAdminListings, useDeleteAdminListing } from "@workspace/api-client-react";

const STATUS_COLORS: Record<string, string> = {
  active: "#22C55E",
  sold: "#6B7280",
  deleted: "#EF4444",
  pending: "#F59E0B",
};

const STATUS_LABELS: Record<string, string> = {
  active: "Ativo",
  sold: "Vendido",
  deleted: "Deletado",
  pending: "Pendente",
};

export default function AdminListingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const paddingTop = insets.top + (Platform.OS === "web" ? 67 : 0);

  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");

  const { data, isLoading, refetch, isRefetching } = useGetAdminListings({
    search: query || undefined,
    limit: 50,
  });

  const { mutate: deleteListing, isPending: deleting } = useDeleteAdminListing({
    mutation: {
      onSuccess: () => {
        Alert.alert("Removido", "Anúncio removido com sucesso.");
        refetch();
      },
      onError: () => Alert.alert("Erro", "Não foi possível remover o anúncio."),
    },
  });

  function confirmDelete(id: string, title: string) {
    Alert.alert(
      "Remover anúncio",
      `Tem certeza que deseja remover "${title}"? Esta ação não pode ser desfeita.`,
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

  const listings = data?.listings ?? [];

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
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>Gerenciar Anúncios</Text>
        <View style={[styles.adminBadge, { backgroundColor: colors.destructive }]}>
          <Feather name="shield" size={12} color="#fff" />
          <Text style={styles.adminBadgeText}>ADMIN</Text>
        </View>
      </View>

      {/* Search */}
      <View style={[styles.searchBar, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
        <Feather name="search" size={16} color={colors.mutedForeground} />
        <TextInput
          style={[styles.searchInput, { color: colors.foreground }]}
          placeholder="Buscar por título ou jogo..."
          placeholderTextColor={colors.mutedForeground}
          value={search}
          onChangeText={setSearch}
          onSubmitEditing={() => setQuery(search)}
          returnKeyType="search"
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => { setSearch(""); setQuery(""); }}>
            <Feather name="x" size={16} color={colors.mutedForeground} />
          </TouchableOpacity>
        )}
      </View>

      {/* Counter */}
      {!isLoading && (
        <View style={[styles.counterRow, { borderBottomColor: colors.border }]}>
          <Text style={[styles.counterText, { color: colors.mutedForeground }]}>
            {listings.length} anúncio{listings.length !== 1 ? "s" : ""} encontrado{listings.length !== 1 ? "s" : ""}
          </Text>
        </View>
      )}

      {/* List */}
      {isLoading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={listings}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32 }}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={colors.primary} />}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Feather name="package" size={40} color={colors.mutedForeground} />
              <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
                Nenhum anúncio encontrado
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.cardTop}>
                <View style={styles.cardInfo}>
                  <Text style={[styles.cardTitle, { color: colors.foreground }]} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={[styles.cardGame, { color: colors.mutedForeground }]} numberOfLines={1}>
                    {item.game}
                  </Text>
                </View>
                <Text style={[styles.cardPrice, { color: colors.primary }]}>
                  R$ {Number(item.price).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                </Text>
              </View>

              <View style={styles.cardBottom}>
                <View style={[styles.statusBadge, { backgroundColor: (STATUS_COLORS[item.status] ?? "#6B7280") + "22" }]}>
                  <View style={[styles.statusDot, { backgroundColor: STATUS_COLORS[item.status] ?? "#6B7280" }]} />
                  <Text style={[styles.statusText, { color: STATUS_COLORS[item.status] ?? "#6B7280" }]}>
                    {STATUS_LABELS[item.status] ?? item.status}
                  </Text>
                </View>

                <Text style={[styles.cardDate, { color: colors.mutedForeground }]}>
                  {new Date(item.createdAt).toLocaleDateString("pt-BR")}
                </Text>

                {item.status !== "deleted" && (
                  <TouchableOpacity
                    style={[styles.deleteBtn, { backgroundColor: colors.destructive + "22" }]}
                    onPress={() => confirmDelete(item.id, item.title)}
                    disabled={deleting}
                  >
                    <Feather name="trash-2" size={15} color={colors.destructive} />
                    <Text style={[styles.deleteBtnText, { color: colors.destructive }]}>Remover</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          )}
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
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 4,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14, fontFamily: "DMSans_400Regular", padding: 0 },
  counterRow: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  counterText: { fontSize: 12, fontFamily: "DMSans_400Regular" },
  emptyState: { alignItems: "center", paddingTop: 60, gap: 12 },
  emptyText: { fontSize: 15, fontFamily: "DMSans_400Regular" },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    marginBottom: 10,
    gap: 10,
  },
  cardTop: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  cardInfo: { flex: 1, gap: 2 },
  cardTitle: { fontSize: 15, fontFamily: "DMSans_600SemiBold" },
  cardGame: { fontSize: 12, fontFamily: "DMSans_400Regular" },
  cardPrice: { fontSize: 15, fontFamily: "Syne_700Bold" },
  cardBottom: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    gap: 5,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 11, fontFamily: "DMSans_600SemiBold" },
  cardDate: { fontSize: 11, fontFamily: "DMSans_400Regular", flex: 1 },
  deleteBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    gap: 5,
  },
  deleteBtnText: { fontSize: 12, fontFamily: "DMSans_600SemiBold" },
});
