import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Platform,
  ActivityIndicator,
  Image,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useColors } from "@/hooks/useColors";
import { useGetGaragem } from "@workspace/api-client-react";

export default function GaragemScreen() {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const router = useRouter();
  const [category, setCategory] = useState<"car" | "property" | "kk" | undefined>();

  const { data, isLoading, refetch } = useGetGaragem({
    category,
    limit: 20,
  });

  const listings = data?.listings ?? [];
  const paddingBottom = insets.bottom + (Platform.OS === "web" ? 84 : 80);
  const paddingTop = insets.top + (Platform.OS === "web" ? 67 : 0);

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
        <Text style={[styles.title, { color: colors.foreground }]}>Garagem</Text>
        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          Itens consignados por jogadores verificados
        </Text>

        {/* Category filter */}
        <View style={styles.filters}>
          {([undefined, "car", "property", "kk"] as const).map((cat) => (
            <TouchableOpacity
              key={String(cat)}
              style={[
                styles.filterChip,
                {
                  backgroundColor: category === cat ? colors.primary : colors.secondary,
                  borderColor: category === cat ? colors.primary : colors.border,
                },
              ]}
              onPress={() => setCategory(cat)}
            >
              <Text
                style={[
                  styles.filterChipText,
                  { color: category === cat ? colors.primaryForeground : colors.mutedForeground },
                ]}
              >
                {cat === undefined ? "Todos" : cat === "car" ? "Carros" : cat === "property" ? "Imóveis" : "KK"}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {isLoading ? (
        <View style={styles.loader}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : listings.length === 0 ? (
        <View style={styles.emptyState}>
          <Feather name="inbox" size={48} color={colors.muted} />
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
            Garagem vazia
          </Text>
          <Text style={[styles.emptySubtitle, { color: colors.mutedForeground }]}>
            Ainda não há itens disponíveis nesta categoria
          </Text>
        </View>
      ) : (
        <FlatList
          data={listings}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.listContent, { paddingBottom }]}
          onRefresh={refetch}
          refreshing={isLoading}
          renderItem={({ item }) => {
            const firstPhoto = item.photos?.[0]?.url ?? null;
            return (
              <TouchableOpacity
                style={[styles.itemCard, { backgroundColor: colors.card, borderColor: colors.border }]}
                onPress={() => router.push(`/listing/${item.id}` as any)}
                activeOpacity={0.75}
              >
                <View style={[styles.itemPhoto, { backgroundColor: colors.secondary }]}>
                  {firstPhoto ? (
                    <Image source={{ uri: firstPhoto }} style={styles.itemPhotoImg} resizeMode="cover" />
                  ) : (
                    <Feather name="image" size={24} color={colors.mutedForeground} />
                  )}
                </View>
                <View style={styles.itemInfo}>
                  <Text style={[styles.itemTitle, { color: colors.foreground }]} numberOfLines={2}>
                    {item.title}
                  </Text>
                  <Text style={[styles.itemPrice, { color: colors.primary }]}>
                    R$ {Number(item.price).toLocaleString("pt-BR")}
                  </Text>
                  <View style={styles.itemMeta}>
                    <View style={[styles.garagemBadge, { backgroundColor: `${colors.accent}20` }]}>
                      <Feather name="shield" size={12} color={colors.accent} />
                      <Text style={[styles.garagemBadgeText, { color: colors.accent }]}>Garagem</Text>
                    </View>
                    <Text style={[styles.itemCode, { color: colors.mutedForeground }]}>
                      {item.listingCode}
                    </Text>
                  </View>
                </View>
                <Feather name="chevron-right" size={18} color={colors.mutedForeground} />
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
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    gap: 4,
  },
  title: { fontSize: 24, fontFamily: "Syne_700Bold" },
  subtitle: { fontSize: 13, fontFamily: "DMSans_400Regular", marginBottom: 8 },
  filters: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
  },
  filterChipText: { fontSize: 13, fontFamily: "DMSans_500Medium" },
  loader: { flex: 1, justifyContent: "center", alignItems: "center" },
  emptyState: { flex: 1, justifyContent: "center", alignItems: "center", gap: 12 },
  emptyTitle: { fontSize: 17, fontFamily: "DMSans_600SemiBold" },
  emptySubtitle: { fontSize: 14, fontFamily: "DMSans_400Regular", textAlign: "center", paddingHorizontal: 32 },
  listContent: { padding: 16, gap: 12 },
  itemCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
    gap: 12,
    padding: 12,
  },
  itemPhoto: {
    width: 72,
    height: 72,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
  },
  itemPhotoImg: { width: "100%", height: "100%" },
  itemInfo: { flex: 1, gap: 4 },
  itemTitle: { fontSize: 14, fontFamily: "DMSans_600SemiBold", lineHeight: 20 },
  itemPrice: { fontSize: 16, fontFamily: "Syne_700Bold" },
  itemMeta: { flexDirection: "row", alignItems: "center", gap: 8 },
  garagemBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    gap: 4,
  },
  garagemBadgeText: { fontSize: 10, fontFamily: "DMSans_600SemiBold" },
  itemCode: { fontSize: 11, fontFamily: "DMSans_400Regular" },
});
