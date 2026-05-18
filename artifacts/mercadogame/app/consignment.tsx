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
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/contexts/AuthContext";
import {
  useGetMyConsignments,
  useCreateConsignment,
  useDeleteConsignment,
} from "@workspace/api-client-react";

const STATUS_LABEL: Record<string, string> = {
  pending_curation: "Em curadoria",
  listed: "Anunciado",
  sold: "Vendido",
  returned: "Devolvido",
  expired: "Expirado",
};

const STATUS_COLOR: Record<string, string> = {
  pending_curation: "#F59E0B",
  listed: "#10B981",
  sold: "#7C3AED",
  returned: "#6B7280",
  expired: "#EF4444",
};

export default function ConsignmentScreen() {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const router = useRouter();
  const { user } = useAuth();

  const paddingTop = insets.top + (Platform.OS === "web" ? 16 : 0);
  const isPremium = user?.premiumUntil ? new Date(user.premiumUntil) > new Date() : false;

  const [addModal, setAddModal] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [pixKey, setPixKey] = useState("");

  const { data, isLoading, refetch, isRefetching } = useGetMyConsignments();
  const { mutate: createItem, isPending: creating } = useCreateConsignment({
    mutation: {
      onSuccess: () => {
        setAddModal(false);
        resetForm();
        refetch();
        Alert.alert("Enviado!", "Seu item foi enviado para curadoria. Avisaremos quando for anunciado.");
      },
      onError: () => Alert.alert("Erro", "Não foi possível enviar o item. Tente novamente."),
    },
  });
  const { mutate: deleteItem, isPending: deleting } = useDeleteConsignment({
    mutation: {
      onSuccess: () => {
        refetch();
        Alert.alert("Devolvido", "Solicitação de devolução registrada.");
      },
      onError: () => Alert.alert("Erro", "Não foi possível solicitar a devolução."),
    },
  });

  function resetForm() {
    setTitle("");
    setDescription("");
    setMinPrice("");
    setMaxPrice("");
    setPixKey("");
  }

  function handleSubmit() {
    const cleanTitle = title.trim().slice(0, 120);
    const cleanDesc = description.trim().slice(0, 2000);
    const cleanPix = pixKey.trim().slice(0, 200);
    const min = Number(minPrice.replace(/\D/g, ""));
    const max = Number(maxPrice.replace(/\D/g, ""));

    if (!cleanTitle || cleanTitle.length < 3) {
      Alert.alert("Atenção", "O título deve ter pelo menos 3 caracteres.");
      return;
    }
    if (!cleanPix) {
      Alert.alert("Atenção", "Informe sua chave PIX para receber o pagamento.");
      return;
    }
    if (!min || !max || min > max) {
      Alert.alert("Atenção", "Informe preços mínimo e máximo válidos.");
      return;
    }

    createItem({
      data: {
        title: cleanTitle,
        description: cleanDesc,
        minPrice: min,
        maxPrice: max,
        ownerPixKey: cleanPix,
      },
    });
  }

  function handleDelete(id: string, itemTitle: string) {
    Alert.alert(
      "Solicitar devolução",
      `Deseja solicitar a devolução de "${itemTitle}"?`,
      [
        { text: "Cancelar", style: "cancel" },
        { text: "Solicitar", onPress: () => deleteItem({ id }) },
      ],
    );
  }

  const items = data?.items ?? [];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: paddingTop + 16, borderBottomColor: colors.border }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Feather name="arrow-left" size={22} color={colors.foreground} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>Meus itens na Garagem</Text>
        {isPremium && (
          <TouchableOpacity
            style={[styles.addBtn, { backgroundColor: colors.accent }]}
            onPress={() => setAddModal(true)}
          >
            <Feather name="plus" size={18} color="#fff" />
          </TouchableOpacity>
        )}
      </View>

      {/* Premium gate */}
      {!isPremium && (
        <View style={[styles.premiumGate, { backgroundColor: `${colors.accent}15`, borderColor: `${colors.accent}30`, margin: 16, borderRadius: 16 }]}>
          <Text style={styles.premiumGateEmoji}>⚡</Text>
          <Text style={[styles.premiumGateTitle, { color: colors.foreground }]}>Recurso Premium</Text>
          <Text style={[styles.premiumGateSub, { color: colors.mutedForeground }]}>
            A Garagem é exclusiva para assinantes Premium. Envie seus itens e a gente cuida da venda por você!
          </Text>
          <TouchableOpacity
            style={[styles.premiumGateBtn, { backgroundColor: colors.accent }]}
            onPress={() => router.push("/premium" as never)}
          >
            <Feather name="zap" size={16} color="#fff" />
            <Text style={styles.premiumGateBtnText}>Assinar Premium</Text>
          </TouchableOpacity>
        </View>
      )}

      {isLoading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 40 }}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={colors.primary} />}
        >
          {isPremium && items.length === 0 && (
            <View style={styles.emptyState}>
              <Feather name="inbox" size={44} color={colors.mutedForeground} />
              <Text style={[styles.emptyTitle, { color: colors.foreground }]}>Nenhum item na Garagem</Text>
              <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
                Envie até 5 itens e a gente cuida da venda por você.
              </Text>
              <TouchableOpacity
                style={[styles.emptyBtn, { backgroundColor: colors.primary }]}
                onPress={() => setAddModal(true)}
              >
                <Feather name="plus" size={16} color="#fff" />
                <Text style={styles.emptyBtnText}>Enviar item</Text>
              </TouchableOpacity>
            </View>
          )}

          {items.map((item) => (
            <View key={item.id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.cardHeader}>
                <Text style={[styles.cardTitle, { color: colors.foreground }]} numberOfLines={2}>{item.title}</Text>
                <View style={[styles.statusBadge, { backgroundColor: `${STATUS_COLOR[item.status] ?? "#6B7280"}22` }]}>
                  <View style={[styles.statusDot, { backgroundColor: STATUS_COLOR[item.status] ?? "#6B7280" }]} />
                  <Text style={[styles.statusText, { color: STATUS_COLOR[item.status] ?? "#6B7280" }]}>
                    {STATUS_LABEL[item.status] ?? item.status}
                  </Text>
                </View>
              </View>

              {item.description ? (
                <Text style={[styles.cardDesc, { color: colors.mutedForeground }]} numberOfLines={2}>
                  {item.description}
                </Text>
              ) : null}

              <View style={styles.priceRow}>
                <Text style={[styles.priceText, { color: colors.mutedForeground }]}>
                  R$ {item.minPrice.toLocaleString("pt-BR")} – R$ {item.maxPrice.toLocaleString("pt-BR")}
                </Text>
              </View>

              <Text style={[styles.cardMeta, { color: colors.mutedForeground }]}>
                Expira em {new Date(item.expiresAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" })}
              </Text>

              {item.status === "pending_curation" && (
                <TouchableOpacity
                  style={[styles.returnBtn, { borderColor: colors.destructive }]}
                  onPress={() => handleDelete(item.id, item.title)}
                  disabled={deleting}
                >
                  <Feather name="rotate-ccw" size={13} color={colors.destructive} />
                  <Text style={[styles.returnBtnText, { color: colors.destructive }]}>Solicitar devolução</Text>
                </TouchableOpacity>
              )}
            </View>
          ))}
        </ScrollView>
      )}

      {/* Add item modal */}
      <Modal visible={addModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.foreground }]}>Enviar item para a Garagem</Text>
              <TouchableOpacity onPress={() => { setAddModal(false); resetForm(); }}>
                <Feather name="x" size={20} color={colors.mutedForeground} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
              <View style={{ gap: 12 }}>
                <View style={styles.field}>
                  <Text style={[styles.fieldLabel, { color: colors.foreground }]}>Título *</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.secondary, borderColor: colors.border, color: colors.foreground }]}
                    placeholder="Ex: Elegy RH8 Stock completo"
                    placeholderTextColor={colors.mutedForeground}
                    value={title}
                    onChangeText={setTitle}
                    maxLength={120}
                  />
                </View>

                <View style={styles.field}>
                  <Text style={[styles.fieldLabel, { color: colors.foreground }]}>Descrição</Text>
                  <TextInput
                    style={[styles.input, styles.inputMultiline, { backgroundColor: colors.secondary, borderColor: colors.border, color: colors.foreground }]}
                    placeholder="Descreva o item com detalhes..."
                    placeholderTextColor={colors.mutedForeground}
                    value={description}
                    onChangeText={setDescription}
                    multiline
                    maxLength={2000}
                  />
                </View>

                <View style={styles.priceFields}>
                  <View style={[styles.field, { flex: 1 }]}>
                    <Text style={[styles.fieldLabel, { color: colors.foreground }]}>Preço mín (R$) *</Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: colors.secondary, borderColor: colors.border, color: colors.foreground }]}
                      placeholder="0"
                      placeholderTextColor={colors.mutedForeground}
                      value={minPrice}
                      onChangeText={setMinPrice}
                      keyboardType="numeric"
                    />
                  </View>
                  <View style={[styles.field, { flex: 1 }]}>
                    <Text style={[styles.fieldLabel, { color: colors.foreground }]}>Preço máx (R$) *</Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: colors.secondary, borderColor: colors.border, color: colors.foreground }]}
                      placeholder="0"
                      placeholderTextColor={colors.mutedForeground}
                      value={maxPrice}
                      onChangeText={setMaxPrice}
                      keyboardType="numeric"
                    />
                  </View>
                </View>

                <View style={styles.field}>
                  <Text style={[styles.fieldLabel, { color: colors.foreground }]}>Chave PIX *</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: colors.secondary, borderColor: colors.border, color: colors.foreground }]}
                    placeholder="CPF, telefone, e-mail ou chave aleatória"
                    placeholderTextColor={colors.mutedForeground}
                    value={pixKey}
                    onChangeText={setPixKey}
                    maxLength={200}
                    autoCapitalize="none"
                  />
                </View>

                <View style={[styles.infoBox, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
                  <Feather name="info" size={14} color={colors.mutedForeground} />
                  <Text style={[styles.infoText, { color: colors.mutedForeground }]}>
                    Itens ficam disponíveis por 30 dias. A comissão da Garagem é de 15% sobre a venda.
                  </Text>
                </View>
              </View>
            </ScrollView>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.cancelBtn, { borderColor: colors.border }]}
                onPress={() => { setAddModal(false); resetForm(); }}
              >
                <Text style={[styles.cancelBtnText, { color: colors.foreground }]}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmBtn, { backgroundColor: colors.primary, opacity: creating ? 0.7 : 1 }]}
                onPress={handleSubmit}
                disabled={creating}
              >
                {creating ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.confirmBtnText}>Enviar</Text>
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
    paddingHorizontal: 16, paddingBottom: 16,
    borderBottomWidth: 1, gap: 12,
  },
  backBtn: { padding: 4 },
  headerTitle: { flex: 1, fontSize: 18, fontFamily: "Syne_700Bold" },
  addBtn: {
    width: 36, height: 36, borderRadius: 10,
    justifyContent: "center", alignItems: "center",
  },
  premiumGate: {
    alignItems: "center", padding: 24, gap: 10, borderWidth: 1,
  },
  premiumGateEmoji: { fontSize: 36 },
  premiumGateTitle: { fontSize: 18, fontFamily: "Syne_700Bold" },
  premiumGateSub: { fontSize: 13, fontFamily: "DMSans_400Regular", textAlign: "center", lineHeight: 20 },
  premiumGateBtn: {
    flexDirection: "row", alignItems: "center", gap: 6,
    paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12,
  },
  premiumGateBtnText: { fontSize: 15, fontFamily: "Syne_700Bold", color: "#fff" },
  emptyState: { alignItems: "center", gap: 12, paddingVertical: 48 },
  emptyTitle: { fontSize: 16, fontFamily: "Syne_700Bold" },
  emptySub: { fontSize: 13, fontFamily: "DMSans_400Regular", textAlign: "center" },
  emptyBtn: {
    flexDirection: "row", alignItems: "center", gap: 6,
    paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12, marginTop: 4,
  },
  emptyBtnText: { fontSize: 14, fontFamily: "DMSans_600SemiBold", color: "#fff" },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 8 },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 8 },
  cardTitle: { flex: 1, fontSize: 15, fontFamily: "DMSans_600SemiBold" },
  statusBadge: {
    flexDirection: "row", alignItems: "center", gap: 5,
    paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 11, fontFamily: "DMSans_600SemiBold" },
  cardDesc: { fontSize: 13, fontFamily: "DMSans_400Regular", lineHeight: 18 },
  priceRow: { flexDirection: "row", alignItems: "center" },
  priceText: { fontSize: 13, fontFamily: "DMSans_500Medium" },
  cardMeta: { fontSize: 12, fontFamily: "DMSans_400Regular" },
  returnBtn: {
    flexDirection: "row", alignItems: "center", gap: 6,
    paddingVertical: 8, paddingHorizontal: 12,
    borderRadius: 8, borderWidth: 1, alignSelf: "flex-start",
  },
  returnBtnText: { fontSize: 12, fontFamily: "DMSans_500Medium" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "flex-end" },
  modalBox: {
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    borderWidth: 1, padding: 20, gap: 16,
  },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  modalTitle: { fontSize: 17, fontFamily: "Syne_700Bold" },
  field: { gap: 6 },
  fieldLabel: { fontSize: 13, fontFamily: "DMSans_600SemiBold" },
  input: {
    borderWidth: 1, borderRadius: 10, padding: 12,
    fontSize: 14, fontFamily: "DMSans_400Regular",
  },
  inputMultiline: { minHeight: 80, textAlignVertical: "top" },
  priceFields: { flexDirection: "row", gap: 10 },
  infoBox: {
    flexDirection: "row", gap: 8, alignItems: "flex-start",
    padding: 12, borderRadius: 10, borderWidth: 1,
  },
  infoText: { flex: 1, fontSize: 12, fontFamily: "DMSans_400Regular", lineHeight: 17 },
  modalActions: { flexDirection: "row", gap: 10 },
  cancelBtn: { flex: 1, alignItems: "center", paddingVertical: 14, borderRadius: 12, borderWidth: 1 },
  cancelBtnText: { fontSize: 15, fontFamily: "DMSans_500Medium" },
  confirmBtn: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 14, borderRadius: 12 },
  confirmBtnText: { fontSize: 15, fontFamily: "DMSans_600SemiBold", color: "#fff" },
});
