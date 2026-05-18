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
import { useGetAdminGaragem } from "@workspace/api-client-react";

export default function AdminGaragemScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const paddingTop = insets.top + (Platform.OS === "web" ? 67 : 0);

  const [publishModal, setPublishModal] = useState<{
    visible: boolean;
    itemId: string;
    title: string;
    minPrice: number;
    maxPrice: number;
  }>({ visible: false, itemId: "", title: "", minPrice: 0, maxPrice: 0 });
  const [publishPrice, setPublishPrice] = useState("");

  const { data, isLoading, refetch, isRefetching } = useGetAdminGaragem({ status: "pending_curation", limit: 50 });

  const handlePublish = async () => {
    const price = parseFloat(publishPrice.replace(",", "."));
    if (isNaN(price) || price <= 0) {
      Alert.alert("Atenção", "Informe um preço válido.");
      return;
    }
    if (price < publishModal.minPrice || price > publishModal.maxPrice) {
      Alert.alert(
        "Preço fora do intervalo",
        `O preço deve estar entre R$ ${publishModal.minPrice.toFixed(2)} e R$ ${publishModal.maxPrice.toFixed(2)}.`
      );
      return;
    }
    // TODO: call publish mutation when hooked to API
    Alert.alert("Em breve", "Publicação de garagem será integrada com Mercado Pago na Task #8.");
    setPublishModal({ visible: false, itemId: "", title: "", minPrice: 0, maxPrice: 0 });
    setPublishPrice("");
  };

  const items = data?.items ?? [];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: paddingTop + 12, borderBottomColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.backBtn, { backgroundColor: colors.secondary }]}
          onPress={() => router.back()}
        >
          <Feather name="arrow-left" size={20} color={colors.foreground} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>Garagem — Curadoria</Text>
        <View style={[styles.countBadge, { backgroundColor: colors.accent }]}>
          <Text style={styles.countText}>{items.length}</Text>
        </View>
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
              Revise cada item antes de publicar. O dono recebe 90% do valor da venda automaticamente via PIX.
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
                <View style={[styles.statusPill, { backgroundColor: colors.accent + "22" }]}>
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
                  <Text style={[styles.priceLabel, { color: colors.mutedForeground }]}>PIX do dono:</Text>
                  <Text style={[styles.priceValue, { color: colors.foreground }]}>{item.ownerPixKey}</Text>
                </View>
              </View>

              <Text style={[styles.expiryText, { color: colors.mutedForeground }]}>
                ⏳ Expira em {new Date(item.expiresAt).toLocaleDateString("pt-BR")}
              </Text>

              <TouchableOpacity
                style={[styles.publishBtn, { backgroundColor: colors.primary }]}
                onPress={() => {
                  setPublishModal({
                    visible: true,
                    itemId: item.id,
                    title: item.title,
                    minPrice: item.minPrice,
                    maxPrice: item.maxPrice,
                  });
                  setPublishPrice(String(item.maxPrice));
                }}
              >
                <Feather name="upload-cloud" size={15} color="#fff" />
                <Text style={styles.publishBtnText}>Publicar no Marketplace</Text>
              </TouchableOpacity>
            </View>
          ))}
        </ScrollView>
      )}

      {/* Publish modal */}
      <Modal visible={publishModal.visible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>Publicar Item</Text>
            <Text style={[styles.modalItemTitle, { color: colors.primary }]}>{publishModal.title}</Text>
            <Text style={[styles.modalSub, { color: colors.mutedForeground }]}>
              Defina o preço de venda entre R$ {publishModal.minPrice.toFixed(2)} e R$ {publishModal.maxPrice.toFixed(2)}
            </Text>

            <View style={[styles.priceInputContainer, { borderColor: colors.border, backgroundColor: colors.secondary }]}>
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

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.cancelBtn, { borderColor: colors.border }]}
                onPress={() => { setPublishModal({ visible: false, itemId: "", title: "", minPrice: 0, maxPrice: 0 }); setPublishPrice(""); }}
              >
                <Text style={[styles.cancelBtnText, { color: colors.foreground }]}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmBtn, { backgroundColor: colors.primary }]}
                onPress={handlePublish}
              >
                <Text style={styles.confirmBtnText}>Publicar</Text>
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
  priceValue: { fontSize: 13, fontFamily: "DMSans_600SemiBold" },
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
    borderWidth: 1, padding: 24, gap: 12,
  },
  modalTitle: { fontSize: 18, fontFamily: "DMSans_600SemiBold" },
  modalItemTitle: { fontSize: 15, fontFamily: "DMSans_500Medium" },
  modalSub: { fontSize: 13, fontFamily: "DMSans_400Regular" },
  priceInputContainer: {
    flexDirection: "row", alignItems: "center", gap: 6,
    borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12,
  },
  currencySymbol: { fontSize: 16, fontFamily: "DMSans_600SemiBold" },
  priceInput: { flex: 1, fontSize: 20, fontFamily: "Syne_700Bold" },
  modalActions: { flexDirection: "row", gap: 10, marginTop: 4 },
  cancelBtn: { flex: 1, alignItems: "center", paddingVertical: 14, borderRadius: 12, borderWidth: 1 },
  cancelBtnText: { fontSize: 15, fontFamily: "DMSans_500Medium" },
  confirmBtn: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 14, borderRadius: 12 },
  confirmBtnText: { fontSize: 15, fontFamily: "DMSans_600SemiBold", color: "#fff" },
});
