import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  TextInput,
  Modal,
  Platform,
  RefreshControl,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/hooks/useColors";
import {
  useGetAdminGaragem,
  usePublishConsignment,
  useGetGames,
  useGetGameCities,
} from "@workspace/api-client-react";

export default function AdminGaragemScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const paddingTop = insets.top + (Platform.OS === "web" ? 67 : 0);

  // ── Publish modal state ───────────────────────────────────────────────────
  const [modal, setModal] = useState<{
    visible: boolean;
    itemId: string;
    title: string;
    minPrice: number;
    maxPrice: number;
  }>({ visible: false, itemId: "", title: "", minPrice: 0, maxPrice: 0 });

  const [publishPrice, setPublishPrice] = useState("");
  const [selectedGameId, setSelectedGameId] = useState<number>(0);
  const [selectedCityId, setSelectedCityId] = useState<number>(0);

  // ── Data ──────────────────────────────────────────────────────────────────
  const { data, isLoading, refetch, isRefetching } = useGetAdminGaragem({
    status: "pending_curation",
    limit: 50,
  });
  const { data: gamesData } = useGetGames();
  const { data: citiesData } = useGetGameCities(selectedGameId, {
    query: { enabled: selectedGameId > 0 },
  });
  const { mutate: publishItem, isPending: publishing } = usePublishConsignment();

  const items = data?.items ?? [];
  const games = gamesData?.games ?? [];
  const cities = citiesData?.cities ?? [];

  function openModal(item: { id: string; title: string; minPrice: number; maxPrice: number }) {
    setModal({ visible: true, itemId: item.id, title: item.title, minPrice: item.minPrice, maxPrice: item.maxPrice });
    setPublishPrice(String(item.maxPrice));
    setSelectedGameId(0);
    setSelectedCityId(0);
  }

  function closeModal() {
    setModal({ visible: false, itemId: "", title: "", minPrice: 0, maxPrice: 0 });
    setPublishPrice("");
    setSelectedGameId(0);
    setSelectedCityId(0);
  }

  function handlePublish() {
    const price = parseFloat(publishPrice.replace(",", "."));
    if (isNaN(price) || price <= 0) {
      Alert.alert("Atenção", "Informe um preço válido."); return;
    }
    if (price < modal.minPrice || price > modal.maxPrice) {
      Alert.alert("Preço fora do intervalo",
        `O preço deve estar entre R$ ${modal.minPrice.toFixed(2)} e R$ ${modal.maxPrice.toFixed(2)}.`);
      return;
    }
    if (!selectedGameId) {
      Alert.alert("Atenção", "Selecione o jogo do anúncio."); return;
    }

    publishItem(
      {
        id: modal.itemId,
        data: {
          price,
          gameId: selectedGameId,
          cityId: selectedCityId > 0 ? selectedCityId : 1, // fallback city 1 when none selected
        },
      },
      {
        onSuccess: (res) => {
          closeModal();
          refetch();
          Alert.alert(
            "✅ Publicado!",
            `Item publicado com código ${res.listingCode}. O dono foi notificado.`,
          );
        },
        onError: () => Alert.alert("Erro", "Não foi possível publicar o item. Tente novamente."),
      },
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
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>Garagem — Curadoria</Text>
        {items.length > 0 && (
          <View style={[styles.countBadge, { backgroundColor: colors.accent }]}>
            <Text style={styles.countText}>{items.length}</Text>
          </View>
        )}
      </View>

      {isLoading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />
      ) : items.length === 0 ? (
        <View style={styles.emptyState}>
          <Feather name="shopping-bag" size={48} color={colors.mutedForeground} />
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>Fila vazia</Text>
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
            Nenhum item aguardando curadoria.
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={colors.primary} />}
        >
          <View style={[styles.infoBox, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
            <Feather name="info" size={14} color={colors.mutedForeground} />
            <Text style={[styles.infoText, { color: colors.mutedForeground }]}>
              Revise cada item antes de publicar. O dono recebe 85% da venda via PIX automaticamente.
            </Text>
          </View>

          {items.map((item) => (
            <View key={item.id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.cardTop}>
                <View style={[styles.itemIcon, { backgroundColor: colors.secondary }]}>
                  <Feather name="package" size={22} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.itemTitle, { color: colors.foreground }]}>{item.title}</Text>
                  <Text style={[styles.itemDate, { color: colors.mutedForeground }]}>
                    Cadastrado em {new Date(item.createdAt).toLocaleDateString("pt-BR")}
                  </Text>
                </View>
                <View style={[styles.statusPill, { backgroundColor: `${colors.accent}22` }]}>
                  <Text style={[styles.statusPillText, { color: colors.accent }]}>PENDENTE</Text>
                </View>
              </View>

              {item.description ? (
                <Text style={[styles.description, { color: colors.mutedForeground }]} numberOfLines={3}>
                  {item.description}
                </Text>
              ) : null}

              <View style={[styles.priceBox, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
                <View style={styles.priceRow}>
                  <Text style={[styles.priceLabel, { color: colors.mutedForeground }]}>Mín. dono:</Text>
                  <Text style={[styles.priceValue, { color: colors.foreground }]}>
                    R$ {item.minPrice.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                  </Text>
                </View>
                <View style={styles.priceRow}>
                  <Text style={[styles.priceLabel, { color: colors.mutedForeground }]}>Máx. dono:</Text>
                  <Text style={[styles.priceValue, { color: colors.foreground }]}>
                    R$ {item.maxPrice.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                  </Text>
                </View>
                <View style={[styles.divider, { backgroundColor: colors.border }]} />
                <View style={styles.priceRow}>
                  <Text style={[styles.priceLabel, { color: colors.mutedForeground }]}>Chave PIX:</Text>
                  <Text style={[styles.priceValue, { color: colors.foreground }]}>{item.ownerPixKey}</Text>
                </View>
              </View>

              <Text style={[styles.expiryText, { color: colors.mutedForeground }]}>
                ⏳ Expira em {new Date(item.expiresAt).toLocaleDateString("pt-BR")}
              </Text>

              <TouchableOpacity
                style={[styles.publishBtn, { backgroundColor: colors.primary }]}
                onPress={() => openModal(item)}
              >
                <Feather name="upload-cloud" size={15} color="#fff" />
                <Text style={styles.publishBtnText}>Publicar no Marketplace</Text>
              </TouchableOpacity>
            </View>
          ))}
        </ScrollView>
      )}

      {/* ── Publish Modal ─────────────────────────────────────────────────── */}
      <Modal visible={modal.visible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.foreground }]}>Publicar Item</Text>
              <TouchableOpacity onPress={closeModal}>
                <Feather name="x" size={20} color={colors.mutedForeground} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.modalItemTitle, { color: colors.primary }]} numberOfLines={2}>
              {modal.title}
            </Text>
            <Text style={[styles.modalSub, { color: colors.mutedForeground }]}>
              Faixa permitida: R$ {modal.minPrice.toFixed(2)} – R$ {modal.maxPrice.toFixed(2)}
            </Text>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
              <View style={{ gap: 14 }}>
                {/* Preço de venda */}
                <View style={styles.fieldGroup}>
                  <Text style={[styles.fieldLabel, { color: colors.foreground }]}>Preço de venda *</Text>
                  <View style={[styles.priceInputRow, { borderColor: colors.border, backgroundColor: colors.secondary }]}>
                    <Text style={[styles.currencySymbol, { color: colors.mutedForeground }]}>R$</Text>
                    <TextInput
                      style={[styles.priceInput, { color: colors.foreground }]}
                      placeholder="0,00"
                      placeholderTextColor={colors.mutedForeground}
                      value={publishPrice}
                      onChangeText={setPublishPrice}
                      keyboardType="decimal-pad"
                    />
                  </View>
                </View>

                {/* Jogo */}
                <View style={styles.fieldGroup}>
                  <Text style={[styles.fieldLabel, { color: colors.foreground }]}>Jogo *</Text>
                  <View style={styles.chipRow}>
                    {games.map((g) => (
                      <TouchableOpacity
                        key={g.id}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: selectedGameId === g.id ? colors.primary : colors.secondary,
                            borderColor: selectedGameId === g.id ? colors.primary : colors.border,
                          },
                        ]}
                        onPress={() => { setSelectedGameId(g.id); setSelectedCityId(0); }}
                      >
                        <Text style={[styles.chipText, {
                          color: selectedGameId === g.id ? colors.primaryForeground : colors.mutedForeground,
                        }]}>
                          {g.name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                {/* Cidade (opcional) */}
                {cities.length > 0 && (
                  <View style={styles.fieldGroup}>
                    <Text style={[styles.fieldLabel, { color: colors.foreground }]}>
                      Cidade <Text style={{ color: colors.mutedForeground }}>(opcional)</Text>
                    </Text>
                    <View style={styles.chipRow}>
                      {cities.map((c) => (
                        <TouchableOpacity
                          key={c.id}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: selectedCityId === c.id ? colors.primary : colors.secondary,
                              borderColor: selectedCityId === c.id ? colors.primary : colors.border,
                            },
                          ]}
                          onPress={() => setSelectedCityId(c.id)}
                        >
                          <Text style={[styles.chipText, {
                            color: selectedCityId === c.id ? colors.primaryForeground : colors.mutedForeground,
                          }]}>
                            {c.name}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                )}

                <View style={[styles.commissionBox, { backgroundColor: `${colors.accent}15`, borderColor: `${colors.accent}30` }]}>
                  <Feather name="info" size={13} color={colors.accent} />
                  <Text style={[styles.commissionText, { color: colors.accent }]}>
                    15% de comissão da Garagem. Dono recebe 85% via PIX após a venda.
                  </Text>
                </View>
              </View>
            </ScrollView>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.cancelBtn, { borderColor: colors.border }]}
                onPress={closeModal}
              >
                <Text style={[styles.cancelBtnText, { color: colors.foreground }]}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmBtn, { backgroundColor: colors.primary, opacity: publishing ? 0.7 : 1 }]}
                onPress={handlePublish}
                disabled={publishing}
              >
                {publishing ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.confirmBtnText}>Publicar</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: 16, paddingBottom: 12,
    borderBottomWidth: 1, gap: 12,
  },
  backBtn: { width: 40, height: 40, borderRadius: 12, justifyContent: "center", alignItems: "center" },
  headerTitle: { flex: 1, fontSize: 18, fontFamily: "DMSans_600SemiBold" },
  countBadge: {
    minWidth: 26, height: 26, borderRadius: 13,
    justifyContent: "center", alignItems: "center", paddingHorizontal: 6,
  },
  countText: { fontSize: 12, fontFamily: "Syne_700Bold", color: "#fff" },
  emptyState: { flex: 1, justifyContent: "center", alignItems: "center", gap: 12, padding: 40 },
  emptyTitle: { fontSize: 20, fontFamily: "DMSans_600SemiBold" },
  emptyText: { fontSize: 14, fontFamily: "DMSans_400Regular", textAlign: "center" },
  infoBox: {
    flexDirection: "row", gap: 8, padding: 12,
    borderRadius: 12, borderWidth: 1, alignItems: "flex-start",
  },
  infoText: { flex: 1, fontSize: 12, fontFamily: "DMSans_400Regular" },
  card: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 10 },
  cardTop: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  itemIcon: { width: 44, height: 44, borderRadius: 12, justifyContent: "center", alignItems: "center" },
  itemTitle: { fontSize: 15, fontFamily: "DMSans_600SemiBold" },
  itemDate: { fontSize: 12, fontFamily: "DMSans_400Regular", marginTop: 2 },
  statusPill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  statusPillText: { fontSize: 10, fontFamily: "Syne_700Bold" },
  description: { fontSize: 13, fontFamily: "DMSans_400Regular" },
  priceBox: { borderRadius: 10, borderWidth: 1, padding: 10, gap: 6 },
  priceRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  priceLabel: { fontSize: 12, fontFamily: "DMSans_400Regular" },
  priceValue: { fontSize: 13, fontFamily: "DMSans_600SemiBold", flexShrink: 1, textAlign: "right" },
  divider: { height: 1, marginVertical: 2 },
  expiryText: { fontSize: 12, fontFamily: "DMSans_400Regular" },
  publishBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    paddingVertical: 12, borderRadius: 12, gap: 6,
  },
  publishBtnText: { fontSize: 14, fontFamily: "DMSans_600SemiBold", color: "#fff" },

  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "flex-end" },
  modalBox: {
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    borderWidth: 1, padding: 20, gap: 12,
  },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  modalTitle: { fontSize: 18, fontFamily: "Syne_700Bold" },
  modalItemTitle: { fontSize: 14, fontFamily: "DMSans_500Medium" },
  modalSub: { fontSize: 12, fontFamily: "DMSans_400Regular", marginTop: -4 },

  fieldGroup: { gap: 8 },
  fieldLabel: { fontSize: 13, fontFamily: "DMSans_600SemiBold" },
  priceInputRow: {
    flexDirection: "row", alignItems: "center", gap: 6,
    borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12,
  },
  currencySymbol: { fontSize: 16, fontFamily: "DMSans_600SemiBold" },
  priceInput: { flex: 1, fontSize: 20, fontFamily: "Syne_700Bold" },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 12, paddingVertical: 7,
    borderRadius: 16, borderWidth: 1,
  },
  chipText: { fontSize: 13, fontFamily: "DMSans_500Medium" },
  commissionBox: {
    flexDirection: "row", gap: 8, padding: 10,
    borderRadius: 10, borderWidth: 1, alignItems: "flex-start",
  },
  commissionText: { flex: 1, fontSize: 12, fontFamily: "DMSans_400Regular" },

  modalActions: { flexDirection: "row", gap: 10, marginTop: 4 },
  cancelBtn: { flex: 1, alignItems: "center", paddingVertical: 14, borderRadius: 12, borderWidth: 1 },
  cancelBtnText: { fontSize: 15, fontFamily: "DMSans_500Medium" },
  confirmBtn: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 14, borderRadius: 12 },
  confirmBtnText: { fontSize: 15, fontFamily: "DMSans_600SemiBold", color: "#fff" },
});
