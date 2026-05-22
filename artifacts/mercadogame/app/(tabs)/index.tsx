import React, { useState, useCallback, useRef, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  Platform,
  ActivityIndicator,
  Image,
  Modal,
  ScrollView,
  Dimensions,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useColors } from "@/hooks/useColors";
import { useGetListings, useGetGames, useGetGameCities } from "@workspace/api-client-react";
import { useAuth } from "@/contexts/AuthContext";
import { getApiUrl } from "@/lib/api-url";

type Category = "all" | "car" | "property" | "kk";
type SortBy = "newest" | "price_asc" | "price_desc" | "featured";

const CATEGORIES: { key: Category; label: string; icon: string }[] = [
  { key: "all", label: "Tudo", icon: "grid" },
  { key: "car", label: "Carros", icon: "truck" },
  { key: "property", label: "Imóveis", icon: "home" },
  { key: "kk", label: "KK", icon: "dollar-sign" },
];

const SORT_OPTIONS: { key: SortBy; label: string }[] = [
  { key: "newest", label: "Mais recentes" },
  { key: "price_asc", label: "Menor preço" },
  { key: "price_desc", label: "Maior preço" },
  { key: "featured", label: "Destaques" },
];

const PAGE_SIZE = 20;
const SCREEN_WIDTH = Dimensions.get("window").width;

// ─── Banner promocional ───────────────────────────────────────────────────────
function PromoBanner({ onPress }: { onPress: () => void }) {
  return (
    <TouchableOpacity activeOpacity={0.92} onPress={onPress} style={bannerStyles.wrapper}>
      <LinearGradient
        colors={["#5B21B6", "#7C3AED", "#6D28D9"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={bannerStyles.gradient}
      >
        {/* Círculos decorativos de fundo */}
        <View style={[bannerStyles.circle, bannerStyles.circleTopLeft]} />
        <View style={[bannerStyles.circle, bannerStyles.circleBottomRight]} />

        {/* Lado esquerdo — texto principal */}
        <View style={bannerStyles.left}>
          <View style={bannerStyles.tagRow}>
            <Text style={bannerStyles.tagEmoji}>⚡</Text>
            <Text style={bannerStyles.tagText}>SÓ NO APP</Text>
          </View>
          <Text style={bannerStyles.bigTitle}>DESA{"\n"}PEGA</Text>
          <Text style={bannerStyles.subtitle}>Faça sua grana extra</Text>
        </View>

        {/* Lado direito — cards das etapas */}
        <View style={bannerStyles.right}>
          <View style={bannerStyles.stepCard}>
            <Text style={bannerStyles.stepEmoji}>🎮</Text>
            <Text style={bannerStyles.stepText}>Crie 3{"\n"}anúncios</Text>
          </View>
          <View style={bannerStyles.arrow}>
            <Text style={bannerStyles.arrowText}>▼</Text>
          </View>
          <View style={[bannerStyles.stepCard, bannerStyles.stepCardAccent]}>
            <Text style={bannerStyles.stepEmoji}>⭐</Text>
            <Text style={[bannerStyles.stepText, { color: "#7C3AED" }]}>
              Ganhe 3{"\n"}destaques
            </Text>
          </View>
        </View>
      </LinearGradient>
    </TouchableOpacity>
  );
}

const bannerStyles = StyleSheet.create({
  wrapper: {
    marginHorizontal: 16,
    marginBottom: 16,
    marginTop: 4,
    borderRadius: 20,
    overflow: "hidden",
    elevation: 6,
    shadowColor: "#7C3AED",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
  },
  gradient: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 22,
    minHeight: 130,
    gap: 12,
    overflow: "hidden",
  },
  // Círculos decorativos
  circle: {
    position: "absolute",
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  circleTopLeft: { top: -60, left: -40 },
  circleBottomRight: { bottom: -70, right: -30 },
  // Esquerda
  left: { flex: 1, gap: 6 },
  tagRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.15)",
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 20,
    gap: 4,
  },
  tagEmoji: { fontSize: 11 },
  tagText: {
    fontSize: 10,
    fontFamily: "DMSans_700Bold",
    color: "#fff",
    letterSpacing: 1,
  },
  bigTitle: {
    fontSize: 34,
    fontFamily: "Syne_800ExtraBold",
    color: "#fff",
    lineHeight: 36,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 12,
    fontFamily: "DMSans_400Regular",
    color: "rgba(255,255,255,0.75)",
  },
  // Direita
  right: { alignItems: "center", gap: 4 },
  stepCard: {
    backgroundColor: "rgba(255,255,255,0.18)",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
    alignItems: "center",
    minWidth: 110,
    gap: 2,
  },
  stepCardAccent: {
    backgroundColor: "#fff",
  },
  stepEmoji: { fontSize: 16 },
  stepText: {
    fontSize: 12,
    fontFamily: "DMSans_700Bold",
    color: "#fff",
    textAlign: "center",
    lineHeight: 16,
  },
  arrow: { alignItems: "center" },
  arrowText: {
    fontSize: 14,
    color: "rgba(255,255,255,0.6)",
  },
});

export default function MarketplaceScreen() {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const router = useRouter();
  const { token } = useAuth();

  // Favoritos
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!token) return;
    fetch(`${getApiUrl()}/api/listings/saved`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((data) => {
        const ids = (data?.listings ?? []).map((l: { id: string }) => l.id);
        setSavedIds(new Set(ids));
      })
      .catch(() => {});
  }, [token]);

  async function toggleSave(listingId: string, e: { stopPropagation: () => void }) {
    e.stopPropagation();
    if (!token) return;
    const isSaved = savedIds.has(listingId);
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (isSaved) next.delete(listingId);
      else next.add(listingId);
      return next;
    });
    try {
      await fetch(`${getApiUrl()}/api/listings/${listingId}/save`, {
        method: isSaved ? "DELETE" : "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      // Reverter em caso de erro
      setSavedIds((prev) => {
        const next = new Set(prev);
        if (isSaved) next.add(listingId);
        else next.delete(listingId);
        return next;
      });
    }
  }

  // Search & filters
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<Category>("all");
  const [filterModal, setFilterModal] = useState(false);

  // Filter form (inside modal)
  const [draftSort, setDraftSort] = useState<SortBy>("newest");
  const [draftMinPrice, setDraftMinPrice] = useState("");
  const [draftMaxPrice, setDraftMaxPrice] = useState("");
  const [draftGameId, setDraftGameId] = useState<string>("");
  const [draftCityId, setDraftCityId] = useState<string>("");

  // Applied filters
  const [sortBy, setSortBy] = useState<SortBy>("newest");
  const [minPrice, setMinPrice] = useState<number | undefined>();
  const [maxPrice, setMaxPrice] = useState<number | undefined>();
  const [gameId, setGameId] = useState<string>("");
  const [cityId, setCityId] = useState<string>("");

  // Pagination
  const [page, setPage] = useState(0);
  const [allListings, setAllListings] = useState<any[]>([]);
  const [hasMore, setHasMore] = useState(true);
  const loadingMore = useRef(false);

  const { data: gamesData } = useGetGames();
  const { data: citiesData } = useGetGameCities(Number(draftGameId));
  const games = gamesData?.games ?? [];

  const { data, isLoading, isFetching, isError, refetch } = useGetListings({
    category: category !== "all" ? category : undefined,
    search: search || undefined,
    sortBy,
    minPrice,
    maxPrice,
    gameId: gameId ? Number(gameId) : undefined,
    cityId: cityId ? Number(cityId) : undefined,
    limit: PAGE_SIZE,
    page: page + 1,
  });

  // React Query v5 removed onSuccess from useQuery — use useEffect instead
  useEffect(() => {
    if (data === undefined) return;
    const incoming = data.listings ?? [];
    if (page === 0) {
      setAllListings(incoming);
    } else {
      setAllListings((prev) => [...prev, ...incoming]);
    }
    setHasMore(incoming.length === PAGE_SIZE);
    loadingMore.current = false;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const listings = allListings.length > 0 ? allListings : (data?.listings ?? []);

  // Reset pagination when filters change
  const applyFilters = () => {
    setSortBy(draftSort);
    setMinPrice(draftMinPrice ? Number(draftMinPrice) : undefined);
    setMaxPrice(draftMaxPrice ? Number(draftMaxPrice) : undefined);
    setGameId(draftGameId);
    setCityId(draftCityId);
    setPage(0);
    setAllListings([]);
    setHasMore(true);
    setFilterModal(false);
  };

  const clearFilters = () => {
    setDraftSort("newest");
    setDraftMinPrice("");
    setDraftMaxPrice("");
    setDraftGameId("");
    setDraftCityId("");
    setSortBy("newest");
    setMinPrice(undefined);
    setMaxPrice(undefined);
    setGameId("");
    setCityId("");
    setPage(0);
    setAllListings([]);
    setHasMore(true);
    setFilterModal(false);
  };

  const handleCategoryChange = (cat: Category) => {
    setCategory(cat);
    setPage(0);
    setAllListings([]);
    setHasMore(true);
  };

  const handleSearch = useCallback((text: string) => {
    setSearch(text);
    setPage(0);
    setAllListings([]);
    setHasMore(true);
  }, []);

  const handleLoadMore = () => {
    if (loadingMore.current || !hasMore || isFetching) return;
    loadingMore.current = true;
    setPage((p) => p + 1);
  };

  const handleRefresh = () => {
    setPage(0);
    setAllListings([]);
    setHasMore(true);
    refetch();
  };

  const hasActiveFilters =
    sortBy !== "newest" || minPrice !== undefined || maxPrice !== undefined || gameId !== "" || cityId !== "";

  function formatPrice(price: number): string {
    return `R$ ${price.toLocaleString("pt-BR")}`;
  }

  function getCategoryLabel(cat: string): string {
    switch (cat) {
      case "car": return "Carro";
      case "property": return "Imóvel";
      case "kk": return "KK";
      default: return cat;
    }
  }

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
        <View style={styles.headerTop}>
          <Text style={[styles.headerTitle, { color: colors.foreground }]}>
            Marketplace
          </Text>
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: colors.secondary }]}
              onPress={() => router.push("/negotiations" as any)}
            >
              <Feather name="repeat" size={18} color={colors.foreground} />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: colors.secondary }]}
              onPress={() => router.push("/my-listings" as any)}
            >
              <Feather name="list" size={18} color={colors.foreground} />
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.actionBtn,
                {
                  backgroundColor: hasActiveFilters ? colors.primary : colors.secondary,
                },
              ]}
              onPress={() => {
                setDraftSort(sortBy);
                setDraftMinPrice(minPrice ? String(minPrice) : "");
                setDraftMaxPrice(maxPrice ? String(maxPrice) : "");
                setDraftGameId(gameId);
                setDraftCityId(cityId);
                setFilterModal(true);
              }}
            >
              <Feather
                name="sliders"
                size={18}
                color={hasActiveFilters ? "#fff" : colors.foreground}
              />
              {hasActiveFilters && (
                <View style={[styles.filterDot, { backgroundColor: colors.accent }]} />
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Search */}
        <View style={[styles.searchBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Feather name="search" size={16} color={colors.mutedForeground} />
          <TextInput
            style={[styles.searchInput, { color: colors.foreground }]}
            placeholder="Buscar anúncios..."
            placeholderTextColor={colors.mutedForeground}
            value={search}
            onChangeText={handleSearch}
            returnKeyType="search"
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => handleSearch("")}>
              <Feather name="x" size={16} color={colors.mutedForeground} />
            </TouchableOpacity>
          )}
        </View>

        {/* Category filter */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoriesScroll}>
          <View style={styles.categories}>
            {CATEGORIES.map((cat) => (
              <TouchableOpacity
                key={cat.key}
                style={[
                  styles.categoryBtn,
                  {
                    backgroundColor: category === cat.key ? colors.primary : colors.secondary,
                    borderColor: category === cat.key ? colors.primary : colors.border,
                  },
                ]}
                onPress={() => handleCategoryChange(cat.key)}
              >
                <Feather
                  name={cat.icon as "grid"}
                  size={14}
                  color={category === cat.key ? "#fff" : colors.mutedForeground}
                />
                <Text
                  style={[
                    styles.categoryLabel,
                    { color: category === cat.key ? "#fff" : colors.mutedForeground },
                  ]}
                >
                  {cat.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
      </View>

      {/* Listings */}
      {isLoading && page === 0 ? (
        <View style={styles.loader}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : isError ? (
        <View style={styles.emptyState}>
          <Feather name="wifi-off" size={48} color={colors.destructive} />
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
            Erro ao carregar anúncios
          </Text>
          <Text style={[styles.emptySubtitle, { color: colors.mutedForeground }]}>
            Verifique sua conexão e tente novamente
          </Text>
          <TouchableOpacity
            onPress={() => refetch()}
            style={[styles.retryBtn, { backgroundColor: colors.primary }]}
          >
            <Text style={{ color: "#fff", fontFamily: "DMSans_600SemiBold", fontSize: 14 }}>
              Tentar novamente
            </Text>
          </TouchableOpacity>
        </View>
      ) : listings.length === 0 ? (
        <View style={styles.emptyState}>
          <Feather name="shopping-bag" size={48} color={colors.mutedForeground} />
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
            Nenhum anúncio encontrado
          </Text>
          <Text style={[styles.emptySubtitle, { color: colors.mutedForeground }]}>
            Tente ajustar os filtros
          </Text>
        </View>
      ) : (
        <FlatList
          data={listings}
          keyExtractor={(item, index) => `${item.id}-${index}`}
          contentContainerStyle={[styles.listContent, { paddingBottom }]}
          onRefresh={handleRefresh}
          refreshing={isLoading && page === 0}
          numColumns={2}
          columnWrapperStyle={styles.row}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.4}
          ListHeaderComponent={
            <PromoBanner onPress={() => router.push("/listing/create" as any)} />
          }
          ListFooterComponent={
            isFetching && page > 0 ? (
              <View style={styles.footerLoader}>
                <ActivityIndicator size="small" color={colors.primary} />
              </View>
            ) : !hasMore && listings.length > 0 ? (
              <Text style={[styles.footerEnd, { color: colors.mutedForeground }]}>
                Todos os anúncios carregados
              </Text>
            ) : null
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[
                styles.listingCard,
                {
                  backgroundColor: colors.card,
                  borderColor: item.isFeatured ? colors.accent : colors.border,
                  borderWidth: item.isFeatured ? 1.5 : 1,
                },
              ]}
              onPress={() => router.push(`/listing/${item.id}` as never)}
              activeOpacity={0.85}
            >
              {/* Photo */}
              <View style={[styles.cardPhoto, { backgroundColor: colors.secondary }]}>
                {item.photos?.[0]?.url ? (
                  <Image
                    source={{ uri: item.photos[0].url }}
                    style={styles.cardPhotoImage}
                    resizeMode="cover"
                  />
                ) : (
                  <Feather name="image" size={24} color={colors.mutedForeground} />
                )}

                {/* Featured badge */}
                {item.isFeatured && (
                  <View style={[styles.featuredBadge, { backgroundColor: colors.accent }]}>
                    <Feather name="zap" size={10} color="#fff" />
                    <Text style={styles.featuredText}>Destaque</Text>
                  </View>
                )}

                {/* Online dot */}
                {item.sellerIsOnline && (
                  <View style={[styles.onlineDot, { backgroundColor: colors.online, borderColor: colors.card }]} />
                )}

                {/* Save button */}
                <TouchableOpacity
                  style={[styles.saveBtn, { backgroundColor: `${colors.background}CC` }]}
                  onPress={(e) => toggleSave(item.id, e)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Feather
                    name="heart"
                    size={14}
                    color={savedIds.has(item.id) ? "#ef4444" : colors.mutedForeground}
                    fill={savedIds.has(item.id) ? "#ef4444" : "transparent"}
                  />
                </TouchableOpacity>
              </View>

              <View style={styles.cardBody}>
                <View style={[styles.categoryBadge, { backgroundColor: colors.secondary }]}>
                  <Text style={[styles.categoryBadgeText, { color: colors.mutedForeground }]}>
                    {getCategoryLabel(item.category)}
                  </Text>
                </View>
                <Text style={[styles.cardTitle, { color: colors.foreground }]} numberOfLines={2}>
                  {item.title}
                </Text>
                <Text style={[styles.cardPrice, { color: colors.primary }]}>
                  {formatPrice(item.price)}
                </Text>
                <Text style={[styles.cardCode, { color: colors.mutedForeground }]}>
                  {item.listingCode}
                </Text>
              </View>
            </TouchableOpacity>
          )}
        />
      )}

      {/* FAB - Criar anúncio */}
      <TouchableOpacity
        style={[
          styles.fab,
          {
            backgroundColor: colors.primary,
            bottom: paddingBottom + 16,
          },
        ]}
        onPress={() => router.push("/listing/create" as never)}
      >
        <Feather name="plus" size={24} color="#fff" />
      </TouchableOpacity>

      {/* ─── Filter bottom sheet ─── */}
      <Modal visible={filterModal} transparent animationType="slide">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setFilterModal(false)}
        />
        <View
          style={[
            styles.filterSheet,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.sheetHandle}>
            <View style={[styles.handleBar, { backgroundColor: colors.border }]} />
          </View>

          <Text style={[styles.sheetTitle, { color: colors.foreground }]}>Filtros</Text>

          {/* Sort */}
          <Text style={[styles.filterLabel, { color: colors.mutedForeground }]}>Ordenar por</Text>
          <View style={styles.sortGrid}>
            {SORT_OPTIONS.map((opt) => (
              <TouchableOpacity
                key={opt.key}
                style={[
                  styles.sortBtn,
                  {
                    backgroundColor: draftSort === opt.key ? colors.primary : colors.secondary,
                    borderColor: draftSort === opt.key ? colors.primary : colors.border,
                  },
                ]}
                onPress={() => setDraftSort(opt.key)}
              >
                <Text
                  style={[
                    styles.sortBtnText,
                    { color: draftSort === opt.key ? "#fff" : colors.mutedForeground },
                  ]}
                >
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Price range */}
          <Text style={[styles.filterLabel, { color: colors.mutedForeground }]}>Faixa de preço (R$)</Text>
          <View style={styles.priceRow}>
            <View style={[styles.priceInput, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
              <Text style={[styles.priceSymbol, { color: colors.mutedForeground }]}>R$</Text>
              <TextInput
                style={[styles.priceField, { color: colors.foreground }]}
                placeholder="Mín"
                placeholderTextColor={colors.mutedForeground}
                keyboardType="numeric"
                value={draftMinPrice}
                onChangeText={setDraftMinPrice}
              />
            </View>
            <Text style={[styles.priceDash, { color: colors.mutedForeground }]}>—</Text>
            <View style={[styles.priceInput, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
              <Text style={[styles.priceSymbol, { color: colors.mutedForeground }]}>R$</Text>
              <TextInput
                style={[styles.priceField, { color: colors.foreground }]}
                placeholder="Máx"
                placeholderTextColor={colors.mutedForeground}
                keyboardType="numeric"
                value={draftMaxPrice}
                onChangeText={setDraftMaxPrice}
              />
            </View>
          </View>

          {/* Game filter */}
          {games.length > 0 && (
            <>
              <Text style={[styles.filterLabel, { color: colors.mutedForeground }]}>Jogo</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={styles.gameRow}>
                  <TouchableOpacity
                    style={[
                      styles.gameChip,
                      {
                        backgroundColor: draftGameId === "" ? colors.primary : colors.secondary,
                        borderColor: draftGameId === "" ? colors.primary : colors.border,
                      },
                    ]}
                    onPress={() => { setDraftGameId(""); setDraftCityId(""); }}
                  >
                    <Text style={[styles.gameChipText, { color: draftGameId === "" ? "#fff" : colors.mutedForeground }]}>
                      Todos
                    </Text>
                  </TouchableOpacity>
                  {games.map((g: any) => (
                    <TouchableOpacity
                      key={g.id}
                      style={[
                        styles.gameChip,
                        {
                          backgroundColor: draftGameId === String(g.id) ? colors.primary : colors.secondary,
                          borderColor: draftGameId === String(g.id) ? colors.primary : colors.border,
                        },
                      ]}
                      onPress={() => { setDraftGameId(String(g.id)); setDraftCityId(""); }}
                    >
                      <Text style={[styles.gameChipText, { color: draftGameId === String(g.id) ? "#fff" : colors.mutedForeground }]}>
                        {g.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>
            </>
          )}

          {/* City filter — shown only when a game is selected */}
          {draftGameId !== "" && (citiesData?.cities ?? []).length > 0 && (
            <>
              <Text style={[styles.filterLabel, { color: colors.mutedForeground }]}>Cidade</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={styles.gameRow}>
                  <TouchableOpacity
                    style={[
                      styles.gameChip,
                      {
                        backgroundColor: draftCityId === "" ? colors.primary : colors.secondary,
                        borderColor: draftCityId === "" ? colors.primary : colors.border,
                      },
                    ]}
                    onPress={() => setDraftCityId("")}
                  >
                    <Text style={[styles.gameChipText, { color: draftCityId === "" ? "#fff" : colors.mutedForeground }]}>
                      Todas
                    </Text>
                  </TouchableOpacity>
                  {(citiesData?.cities ?? []).map((c: any) => (
                    <TouchableOpacity
                      key={c.id}
                      style={[
                        styles.gameChip,
                        {
                          backgroundColor: draftCityId === String(c.id) ? colors.primary : colors.secondary,
                          borderColor: draftCityId === String(c.id) ? colors.primary : colors.border,
                        },
                      ]}
                      onPress={() => setDraftCityId(String(c.id))}
                    >
                      <Text style={[styles.gameChipText, { color: draftCityId === String(c.id) ? "#fff" : colors.mutedForeground }]}>
                        {c.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>
            </>
          )}

          {/* Actions */}
          <View style={[styles.sheetActions, { paddingBottom: insets.bottom + 8 }]}>
            <TouchableOpacity
              style={[styles.clearBtn, { borderColor: colors.border }]}
              onPress={clearFilters}
            >
              <Text style={[styles.clearBtnText, { color: colors.foreground }]}>Limpar</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.applyBtn, { backgroundColor: colors.primary }]}
              onPress={applyFilters}
            >
              <Text style={styles.applyBtnText}>Aplicar filtros</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  headerTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  headerTitle: {
    fontSize: 24,
    fontFamily: "Syne_700Bold",
  },
  headerActions: { flexDirection: "row", gap: 8 },
  actionBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  filterDot: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontFamily: "DMSans_400Regular",
  },
  categoriesScroll: { marginBottom: 0 },
  categories: {
    flexDirection: "row",
    gap: 8,
    paddingBottom: 2,
  },
  categoryBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    gap: 5,
  },
  categoryLabel: {
    fontSize: 13,
    fontFamily: "DMSans_500Medium",
  },
  loader: { flex: 1, justifyContent: "center", alignItems: "center" },
  emptyState: { flex: 1, justifyContent: "center", alignItems: "center", gap: 12, padding: 40 },
  emptyTitle: { fontSize: 17, fontFamily: "DMSans_600SemiBold", textAlign: "center" },
  emptySubtitle: { fontSize: 14, fontFamily: "DMSans_400Regular", textAlign: "center" },
  retryBtn: { paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12, marginTop: 4 },
  listContent: { paddingHorizontal: 8, paddingTop: 12 },
  row: { gap: 0 },
  footerLoader: { alignItems: "center", paddingVertical: 20 },
  footerEnd: { textAlign: "center", fontSize: 12, fontFamily: "DMSans_400Regular", paddingVertical: 16 },
  listingCard: {
    flex: 1,
    margin: 6,
    borderRadius: 14,
    overflow: "hidden",
  },
  cardPhoto: {
    height: 130,
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
  },
  cardPhotoImage: {
    width: "100%",
    height: "100%",
    position: "absolute",
    top: 0,
    left: 0,
  },
  featuredBadge: {
    position: "absolute",
    top: 8,
    right: 8,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    gap: 3,
  },
  featuredText: { fontSize: 10, fontFamily: "DMSans_600SemiBold", color: "#fff" },
  onlineDot: {
    position: "absolute",
    bottom: 8,
    left: 8,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
  },
  saveBtn: {
    position: "absolute",
    bottom: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  cardBody: { padding: 10, gap: 4 },
  categoryBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  categoryBadgeText: { fontSize: 10, fontFamily: "DMSans_500Medium" },
  cardTitle: { fontSize: 13, fontFamily: "DMSans_600SemiBold", lineHeight: 18 },
  cardPrice: { fontSize: 15, fontFamily: "Syne_700Bold" },
  cardCode: { fontSize: 10, fontFamily: "DMSans_400Regular" },
  fab: {
    position: "absolute",
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  // Filter sheet
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  filterSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 14,
  },
  sheetHandle: { alignItems: "center", marginBottom: 4 },
  handleBar: { width: 40, height: 4, borderRadius: 2 },
  sheetTitle: { fontSize: 18, fontFamily: "Syne_700Bold" },
  filterLabel: { fontSize: 12, fontFamily: "DMSans_600SemiBold", textTransform: "uppercase", letterSpacing: 0.5 },
  sortGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  sortBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  sortBtnText: { fontSize: 13, fontFamily: "DMSans_500Medium" },
  priceRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  priceInput: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 10,
    gap: 4,
  },
  priceSymbol: { fontSize: 14, fontFamily: "DMSans_600SemiBold" },
  priceField: { flex: 1, fontSize: 14, fontFamily: "DMSans_400Regular" },
  priceDash: { fontSize: 16, fontFamily: "DMSans_400Regular" },
  gameRow: { flexDirection: "row", gap: 8, paddingBottom: 4 },
  gameChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  gameChipText: { fontSize: 13, fontFamily: "DMSans_500Medium" },
  sheetActions: { flexDirection: "row", gap: 10, paddingTop: 4 },
  clearBtn: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  clearBtnText: { fontSize: 15, fontFamily: "DMSans_500Medium" },
  applyBtn: {
    flex: 2,
    alignItems: "center",
    paddingVertical: 14,
    borderRadius: 12,
  },
  applyBtnText: { fontSize: 15, fontFamily: "DMSans_600SemiBold", color: "#fff" },
});
