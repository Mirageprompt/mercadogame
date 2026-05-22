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
  ScrollView,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useColors } from "@/hooks/useColors";
import { useGetGaragem } from "@workspace/api-client-react";

const HOW_IT_WORKS = [
  {
    icon: "shield" as const,
    emoji: "🔒",
    title: "Item Verificado",
    description: "O vendedor entrega o item ao consignado. A plataforma confere tudo antes de anunciar.",
    color: "#06B6D4",
    gradient: ["#06B6D420", "#06B6D408"],
  },
  {
    icon: "lock" as const,
    emoji: "🏦",
    title: "Sob Custódia",
    description: "O item fica guardado com segurança na plataforma enquanto estiver anunciado.",
    color: "#A855F7",
    gradient: ["#A855F720", "#A855F708"],
  },
  {
    icon: "zap" as const,
    emoji: "⚡",
    title: "Entrega na Hora",
    description: "Pagamento confirmado via PIX? Item transferido imediatamente. Sem espera.",
    color: "#F59E0B",
    gradient: ["#F59E0B20", "#F59E0B08"],
  },
  {
    icon: "star" as const,
    emoji: "🏆",
    title: "Só Verificados",
    description: "Apenas vendedores com identidade verificada podem consignar itens na Garagem.",
    color: "#10B981",
    gradient: ["#10B98120", "#10B98108"],
  },
];

function HowItWorksSection({ colors }: { colors: ReturnType<typeof useColors> }) {
  return (
    <View style={hiw.container}>
      {/* Banner topo */}
      <View style={[hiw.banner, { backgroundColor: `${colors.primary}15`, borderColor: `${colors.primary}30` }]}>
        <View style={hiw.bannerIconWrap}>
          <Text style={hiw.bannerEmoji}>🚗</Text>
        </View>
        <View style={hiw.bannerText}>
          <Text style={[hiw.bannerTitle, { color: colors.foreground }]}>
            O que é a Garagem?
          </Text>
          <Text style={[hiw.bannerDesc, { color: colors.mutedForeground }]}>
            Um sistema de consignação seguro — o item fica sob custódia da plataforma e você compra sem risco.
          </Text>
        </View>
      </View>

      {/* Label */}
      <Text style={[hiw.sectionLabel, { color: colors.mutedForeground }]}>COMO FUNCIONA</Text>

      {/* Cards horizontais */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={hiw.cardsScroll}
      >
        {HOW_IT_WORKS.map((item, i) => (
          <View
            key={i}
            style={[
              hiw.card,
              {
                backgroundColor: colors.card,
                borderColor: `${item.color}30`,
              },
            ]}
          >
            {/* Ícone */}
            <View style={[hiw.iconCircle, { backgroundColor: `${item.color}20` }]}>
              <Text style={hiw.cardEmoji}>{item.emoji}</Text>
            </View>

            {/* Número */}
            <Text style={[hiw.stepNumber, { color: `${item.color}60` }]}>0{i + 1}</Text>

            <Text style={[hiw.cardTitle, { color: colors.foreground }]}>{item.title}</Text>
            <Text style={[hiw.cardDesc, { color: colors.mutedForeground }]}>{item.description}</Text>

            {/* Linha colorida bottom */}
            <View style={[hiw.cardAccent, { backgroundColor: item.color }]} />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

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
        <ScrollView
          contentContainerStyle={[styles.emptyScroll, { paddingBottom }]}
          showsVerticalScrollIndicator={false}
        >
          <HowItWorksSection colors={colors} />
          <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.emptyIconWrap, { backgroundColor: `${colors.primary}15` }]}>
              <Text style={styles.emptyEmoji}>🚗</Text>
            </View>
            <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
              Nenhum item disponível
            </Text>
            <Text style={[styles.emptySubtitle, { color: colors.mutedForeground }]}>
              Ainda não há itens consignados nesta categoria. Volte em breve!
            </Text>
          </View>
        </ScrollView>
      ) : (
        <FlatList
          data={listings}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.listContent, { paddingBottom }]}
          onRefresh={refetch}
          refreshing={isLoading}
          ListHeaderComponent={<HowItWorksSection colors={colors} />}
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

// ── HowItWorks styles ──────────────────────────────────────────────────────
const hiw = StyleSheet.create({
  container: { paddingTop: 20, paddingBottom: 8 },
  banner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    marginHorizontal: 16,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 20,
  },
  bannerIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(168,85,247,0.15)",
  },
  bannerEmoji: { fontSize: 22 },
  bannerText: { flex: 1, gap: 3 },
  bannerTitle: { fontSize: 15, fontFamily: "DMSans_600SemiBold" },
  bannerDesc: { fontSize: 13, fontFamily: "DMSans_400Regular", lineHeight: 18 },

  sectionLabel: {
    fontSize: 11,
    fontFamily: "DMSans_600SemiBold",
    letterSpacing: 1.2,
    marginLeft: 16,
    marginBottom: 12,
  },

  cardsScroll: {
    paddingHorizontal: 16,
    gap: 12,
    paddingBottom: 4,
  },

  card: {
    width: 170,
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    gap: 6,
    overflow: "hidden",
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 4,
  },
  cardEmoji: { fontSize: 22 },
  stepNumber: {
    fontSize: 11,
    fontFamily: "DMSans_700Bold",
    letterSpacing: 0.5,
  },
  cardTitle: { fontSize: 14, fontFamily: "DMSans_700Bold", lineHeight: 18 },
  cardDesc: { fontSize: 12, fontFamily: "DMSans_400Regular", lineHeight: 17 },
  cardAccent: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 3,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
  },
});

// ── Main styles ────────────────────────────────────────────────────────────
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

  // Empty state redesenhado
  emptyScroll: { flexGrow: 1 },
  emptyCard: {
    alignItems: "center",
    gap: 10,
    marginHorizontal: 16,
    marginTop: 8,
    padding: 28,
    borderRadius: 20,
    borderWidth: 1,
  },
  emptyIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 4,
  },
  emptyEmoji: { fontSize: 32 },
  emptyTitle: { fontSize: 17, fontFamily: "DMSans_600SemiBold" },
  emptySubtitle: { fontSize: 13, fontFamily: "DMSans_400Regular", textAlign: "center", lineHeight: 19 },

  listContent: { paddingHorizontal: 16, paddingBottom: 16, gap: 12 },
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
