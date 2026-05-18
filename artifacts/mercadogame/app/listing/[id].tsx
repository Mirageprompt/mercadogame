import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Platform,
  ActivityIndicator,
  Alert,
  Image,
  Dimensions,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/hooks/useColors";
import { useGetListingById, useCreateNegotiation } from "@workspace/api-client-react";

export default function ListingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useColors();

  const { data, isLoading } = useGetListingById(id ?? "");
  const { mutate: createNeg, isPending } = useCreateNegotiation();
  const [photoIndex, setPhotoIndex] = useState(0);

  const listing = data;
  const photos: string[] = (listing as any)?.photos ?? [];
  const screenWidth = Dimensions.get("window").width;

  if (isLoading) {
    return (
      <View style={[styles.loader, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!listing) {
    return (
      <View style={[styles.loader, { backgroundColor: colors.background }]}>
        <Feather name="alert-circle" size={32} color={colors.destructive} />
        <Text style={[styles.errorText, { color: colors.foreground }]}>
          Anúncio não encontrado
        </Text>
      </View>
    );
  }

  function handleNegotiate() {
    Alert.alert(
      "Iniciar negociação",
      `Deseja iniciar uma negociação por R$ ${Number(listing!.price).toLocaleString("pt-BR")}?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Confirmar",
          onPress: () => {
            createNeg(
              { data: { listingId: id! } },
              {
                onSuccess: (neg: any) => {
                  router.push(`/negotiations/${neg.id}` as any);
                },
                onError: () => {
                  Alert.alert("Erro", "Falha ao iniciar negociação. Tente novamente.");
                },
              },
            );
          },
        },
      ],
    );
  }

  const paddingTop = insets.top + (Platform.OS === "web" ? 67 : 0);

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
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>
          Detalhes do anúncio
        </Text>
        <TouchableOpacity style={[styles.shareBtn, { backgroundColor: colors.secondary }]}>
          <Feather name="share-2" size={18} color={colors.foreground} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 120 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Photo gallery */}
        <View style={[styles.photoArea, { backgroundColor: colors.card }]}>
          {photos.length > 0 ? (
            <>
              <Image
                source={{ uri: photos[photoIndex] }}
                style={{ width: screenWidth, height: 260 }}
                resizeMode="cover"
              />
              {photos.length > 1 && (
                <View style={styles.photoDots}>
                  {photos.map((_: string, i: number) => (
                    <TouchableOpacity
                      key={i}
                      onPress={() => setPhotoIndex(i)}
                      style={[
                        styles.photoDot,
                        { backgroundColor: i === photoIndex ? colors.primary : "rgba(255,255,255,0.5)" },
                      ]}
                    />
                  ))}
                </View>
              )}
            </>
          ) : (
            <>
              <Feather name="image" size={48} color={colors.mutedForeground} />
              <Text style={[styles.photoPlaceholder, { color: colors.mutedForeground }]}>
                Sem fotos
              </Text>
            </>
          )}
        </View>

        {/* Listing info */}
        <View style={styles.infoArea}>
          {(listing as any).isFeatured && (
            <View style={[styles.featuredTag, { backgroundColor: `${colors.accent}20`, borderColor: colors.accent }]}>
              <Feather name="zap" size={12} color={colors.accent} />
              <Text style={[styles.featuredTagText, { color: colors.accent }]}>Anúncio em destaque</Text>
            </View>
          )}

          <Text style={[styles.listingCode, { color: colors.mutedForeground }]}>
            {(listing as any).listingCode}
          </Text>
          <Text style={[styles.listingTitle, { color: colors.foreground }]}>
            {listing.title}
          </Text>
          <Text style={[styles.listingPrice, { color: colors.primary }]}>
            R$ {Number(listing.price).toLocaleString("pt-BR")}
          </Text>

          <View style={[styles.divider, { backgroundColor: colors.border }]} />

          {/* Meta */}
          <View style={styles.metaGrid}>
            {[
              { label: "Categoria", value: listing.category ?? "—" },
              { label: "Jogo", value: (listing as any).gameName ?? "—" },
              { label: "Cidade", value: (listing as any).cityName ?? "—" },
            ].map((m) => (
              <View key={m.label} style={[styles.metaItem, { backgroundColor: colors.card }]}>
                <Text style={[styles.metaLabel, { color: colors.mutedForeground }]}>{m.label}</Text>
                <Text style={[styles.metaValue, { color: colors.foreground }]}>{m.value}</Text>
              </View>
            ))}

            {/* Seller card with online presence */}
            <View style={[styles.metaItem, { backgroundColor: colors.card }]}>
              <Text style={[styles.metaLabel, { color: colors.mutedForeground }]}>Vendedor</Text>
              <View style={styles.sellerRow}>
                <View
                  style={[
                    styles.sellerOnlineDot,
                    {
                      backgroundColor: (listing as any).sellerIsOnline
                        ? colors.online
                        : colors.offline,
                    },
                  ]}
                />
                <Text style={[styles.metaValue, { color: colors.foreground }]}>
                  {(listing as any).sellerName ?? "Anônimo"}
                </Text>
              </View>
              <Text style={[styles.onlineLabel, { color: (listing as any).sellerIsOnline ? colors.online : colors.mutedForeground }]}>
                {(listing as any).sellerIsOnline ? "Online agora" : "Offline"}
              </Text>
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.border }]} />

          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Descrição</Text>
          <Text style={[styles.description, { color: colors.secondaryForeground }]}>
            {listing.description || "Sem descrição."}
          </Text>

          {/* Escrow info */}
          <View style={[styles.escrowInfo, { backgroundColor: `${colors.primary}15`, borderColor: `${colors.primary}30` }]}>
            <Feather name="shield" size={18} color={colors.primary} />
            <View style={styles.escrowText}>
              <Text style={[styles.escrowTitle, { color: colors.foreground }]}>
                Escrow protegido
              </Text>
              <Text style={[styles.escrowSub, { color: colors.mutedForeground }]}>
                O pagamento fica retido até a entrega ser confirmada pelos dois lados.
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Bottom CTA */}
      <View
        style={[
          styles.bottomBar,
          {
            backgroundColor: colors.background,
            borderTopColor: colors.border,
            paddingBottom: insets.bottom + (Platform.OS === "web" ? 16 : 12),
          },
        ]}
      >
        <View style={styles.priceRow}>
          <Text style={[styles.bottomPrice, { color: colors.primary }]}>
            R$ {Number(listing.price).toLocaleString("pt-BR")}
          </Text>
          <Text style={[styles.bottomTax, { color: colors.mutedForeground }]}>+ taxa da plataforma</Text>
        </View>
        <TouchableOpacity
          style={[styles.negotiateBtn, { backgroundColor: colors.primary, opacity: isPending ? 0.7 : 1 }]}
          onPress={handleNegotiate}
          disabled={isPending}
        >
          <Feather name="message-circle" size={18} color={colors.primaryForeground} />
          <Text style={[styles.negotiateBtnText, { color: colors.primaryForeground }]}>
            {isPending ? "Iniciando..." : "Negociar"}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loader: { flex: 1, justifyContent: "center", alignItems: "center", gap: 12 },
  errorText: { fontSize: 16, fontFamily: "DMSans_500Medium" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  backBtn: { width: 40, height: 40, borderRadius: 12, justifyContent: "center", alignItems: "center" },
  headerTitle: { flex: 1, fontSize: 17, fontFamily: "DMSans_600SemiBold" },
  shareBtn: { width: 40, height: 40, borderRadius: 12, justifyContent: "center", alignItems: "center" },
  content: { padding: 0 },
  photoArea: {
    height: 260,
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    overflow: "hidden",
  },
  photoDots: {
    position: "absolute",
    bottom: 10,
    flexDirection: "row",
    gap: 6,
    alignSelf: "center",
  },
  photoDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  photoPlaceholder: { fontSize: 13, fontFamily: "DMSans_400Regular" },
  sellerRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
  sellerOnlineDot: { width: 8, height: 8, borderRadius: 4 },
  onlineLabel: { fontSize: 11, fontFamily: "DMSans_400Regular", marginTop: 2 },
  infoArea: { padding: 20, gap: 14 },
  featuredTag: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    gap: 4,
  },
  featuredTagText: { fontSize: 12, fontFamily: "DMSans_600SemiBold" },
  listingCode: { fontSize: 11, fontFamily: "DMSans_400Regular" },
  listingTitle: { fontSize: 20, fontFamily: "Syne_700Bold", lineHeight: 28 },
  listingPrice: { fontSize: 26, fontFamily: "Syne_700Bold" },
  divider: { height: 1, marginVertical: 4 },
  metaGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  metaItem: {
    flex: 1,
    minWidth: "45%",
    padding: 12,
    borderRadius: 12,
    gap: 4,
  },
  metaLabel: { fontSize: 11, fontFamily: "DMSans_400Regular" },
  metaValue: { fontSize: 14, fontFamily: "DMSans_600SemiBold" },
  sectionTitle: { fontSize: 16, fontFamily: "DMSans_600SemiBold" },
  description: { fontSize: 14, fontFamily: "DMSans_400Regular", lineHeight: 22 },
  escrowInfo: {
    flexDirection: "row",
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 12,
    alignItems: "flex-start",
  },
  escrowText: { flex: 1, gap: 4 },
  escrowTitle: { fontSize: 14, fontFamily: "DMSans_600SemiBold" },
  escrowSub: { fontSize: 12, fontFamily: "DMSans_400Regular", lineHeight: 18 },
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    gap: 12,
  },
  priceRow: { flex: 1 },
  bottomPrice: { fontSize: 20, fontFamily: "Syne_700Bold" },
  bottomTax: { fontSize: 11, fontFamily: "DMSans_400Regular" },
  negotiateBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 14,
    gap: 8,
  },
  negotiateBtnText: { fontSize: 16, fontFamily: "DMSans_600SemiBold" },
});
