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
import { useGetAdminDisputes, useResolveDispute } from "@workspace/api-client-react";

type Resolution = "resolved_seller" | "resolved_buyer";

export default function AdminDisputesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const paddingTop = insets.top + (Platform.OS === "web" ? 67 : 0);

  const [resolveModal, setResolveModal] = useState<{
    visible: boolean;
    disputeId: string;
    buyerName: string;
    sellerName: string;
    amount: number;
  }>({ visible: false, disputeId: "", buyerName: "", sellerName: "", amount: 0 });
  const [adminNotes, setAdminNotes] = useState("");
  const [resolution, setResolution] = useState<Resolution>("resolved_seller");

  const { data, isLoading, refetch, isRefetching } = useGetAdminDisputes({ limit: 50 });

  const { mutate: resolveDispute, isPending: resolving } = useResolveDispute({
    mutation: {
      onSuccess: () => {
        setResolveModal({ visible: false, disputeId: "", buyerName: "", sellerName: "", amount: 0 });
        setAdminNotes("");
        Alert.alert("✅ Resolvido", "Disputa encerrada com sucesso.");
        refetch();
      },
      onError: () => Alert.alert("Erro", "Não foi possível resolver a disputa."),
    },
  });

  const handleResolve = () => {
    if (!adminNotes.trim()) {
      Alert.alert("Atenção", "Adicione uma nota administrativa explicando a decisão.");
      return;
    }
    resolveDispute({
      id: resolveModal.disputeId,
      data: { resolution, adminNotes },
    });
  };

  const disputes = data?.disputes ?? [];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: paddingTop + 12, borderBottomColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.backBtn, { backgroundColor: colors.secondary }]}
          onPress={() => router.back()}
        >
          <Feather name="arrow-left" size={20} color={colors.foreground} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>Disputas Abertas</Text>
        <View style={[styles.countBadge, { backgroundColor: colors.destructive }]}>
          <Text style={styles.countText}>{disputes.length}</Text>
        </View>
      </View>

      {isLoading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />
      ) : disputes.length === 0 ? (
        <View style={styles.emptyState}>
          <Feather name="shield" size={48} color={colors.primary} />
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>Sem disputas!</Text>
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
            Não há disputas abertas no momento.
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 32 }}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={colors.primary} />}
        >
          {disputes.map((dispute) => (
            <View key={dispute.id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.cardTop}>
                <View style={[styles.alertIcon, { backgroundColor: colors.destructive + "22" }]}>
                  <Feather name="alert-triangle" size={20} color={colors.destructive} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.disputeId, { color: colors.mutedForeground }]}>
                    #{dispute.negotiationId.slice(0, 8).toUpperCase()}
                  </Text>
                  <Text style={[styles.disputeAmount, { color: colors.foreground }]}>
                    R$ {dispute.negotiationAmount.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                  </Text>
                </View>
                <View style={[styles.statusPill, {
                  backgroundColor: dispute.status === "open" ? colors.destructive + "22" : colors.primary + "22"
                }]}>
                  <Text style={[styles.statusPillText, {
                    color: dispute.status === "open" ? colors.destructive : colors.primary
                  }]}>
                    {dispute.status === "open" ? "ABERTA" : "RESOLVIDA"}
                  </Text>
                </View>
              </View>

              <View style={[styles.partiesBox, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
                <View style={styles.partyRow}>
                  <Feather name="shopping-cart" size={13} color={colors.mutedForeground} />
                  <Text style={[styles.partyLabel, { color: colors.mutedForeground }]}>Comprador:</Text>
                  <Text style={[styles.partyName, { color: colors.foreground }]}>{dispute.buyerName}</Text>
                </View>
                <View style={styles.partyRow}>
                  <Feather name="tag" size={13} color={colors.mutedForeground} />
                  <Text style={[styles.partyLabel, { color: colors.mutedForeground }]}>Vendedor:</Text>
                  <Text style={[styles.partyName, { color: colors.foreground }]}>{dispute.sellerName}</Text>
                </View>
              </View>

              <View style={[styles.reasonBox, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
                <Text style={[styles.reasonLabel, { color: colors.mutedForeground }]}>Motivo:</Text>
                <Text style={[styles.reasonText, { color: colors.foreground }]}>{dispute.reason}</Text>
              </View>

              {dispute.evidenceUrls && dispute.evidenceUrls.length > 0 && (
                <Text style={[styles.evidenceCount, { color: colors.primary }]}>
                  📎 {dispute.evidenceUrls.length} prova(s) anexada(s)
                </Text>
              )}

              <Text style={[styles.dateText, { color: colors.mutedForeground }]}>
                Aberta em {new Date(dispute.createdAt).toLocaleDateString("pt-BR", {
                  day: "2-digit", month: "2-digit", year: "numeric",
                  hour: "2-digit", minute: "2-digit",
                })}
              </Text>

              {dispute.status === "open" && (
                <TouchableOpacity
                  style={[styles.resolveBtn, { backgroundColor: colors.primary }]}
                  onPress={() => setResolveModal({
                    visible: true,
                    disputeId: dispute.id,
                    buyerName: dispute.buyerName,
                    sellerName: dispute.sellerName,
                    amount: dispute.negotiationAmount,
                  })}
                >
                  <Feather name="check-square" size={15} color="#fff" />
                  <Text style={styles.resolveBtnText}>Resolver disputa</Text>
                </TouchableOpacity>
              )}
            </View>
          ))}
        </ScrollView>
      )}

      {/* Resolve modal */}
      <Modal visible={resolveModal.visible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>Resolver Disputa</Text>
            <Text style={[styles.modalSub, { color: colors.mutedForeground }]}>
              R$ {resolveModal.amount.toLocaleString("pt-BR", { minimumFractionDigits: 2 })} em disputa
            </Text>

            <Text style={[styles.sectionLabel, { color: colors.foreground }]}>Decisão:</Text>
            <View style={styles.resolutionOptions}>
              <TouchableOpacity
                style={[
                  styles.resolutionBtn,
                  { borderColor: resolution === "resolved_seller" ? colors.primary : colors.border },
                  resolution === "resolved_seller" && { backgroundColor: colors.primary + "22" },
                ]}
                onPress={() => setResolution("resolved_seller")}
              >
                <Feather name="tag" size={14} color={resolution === "resolved_seller" ? colors.primary : colors.mutedForeground} />
                <View>
                  <Text style={[styles.resolutionTitle, { color: resolution === "resolved_seller" ? colors.primary : colors.foreground }]}>
                    Liberar ao vendedor
                  </Text>
                  <Text style={[styles.resolutionSub, { color: colors.mutedForeground }]}>
                    {resolveModal.sellerName}
                  </Text>
                </View>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.resolutionBtn,
                  { borderColor: resolution === "resolved_buyer" ? colors.primary : colors.border },
                  resolution === "resolved_buyer" && { backgroundColor: colors.primary + "22" },
                ]}
                onPress={() => setResolution("resolved_buyer")}
              >
                <Feather name="shopping-cart" size={14} color={resolution === "resolved_buyer" ? colors.primary : colors.mutedForeground} />
                <View>
                  <Text style={[styles.resolutionTitle, { color: resolution === "resolved_buyer" ? colors.primary : colors.foreground }]}>
                    Reembolsar comprador
                  </Text>
                  <Text style={[styles.resolutionSub, { color: colors.mutedForeground }]}>
                    {resolveModal.buyerName}
                  </Text>
                </View>
              </TouchableOpacity>
            </View>

            <Text style={[styles.sectionLabel, { color: colors.foreground }]}>Nota administrativa:</Text>
            <TextInput
              style={[styles.input, { borderColor: colors.border, color: colors.foreground, backgroundColor: colors.secondary }]}
              placeholder="Explique a decisão tomada..."
              placeholderTextColor={colors.mutedForeground}
              value={adminNotes}
              onChangeText={setAdminNotes}
              multiline
              numberOfLines={3}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.cancelBtn, { borderColor: colors.border }]}
                onPress={() => { setResolveModal({ visible: false, disputeId: "", buyerName: "", sellerName: "", amount: 0 }); setAdminNotes(""); }}
              >
                <Text style={[styles.cancelBtnText, { color: colors.foreground }]}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmBtn, { backgroundColor: colors.primary }]}
                onPress={handleResolve}
                disabled={resolving}
              >
                {resolving ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.confirmBtnText}>Confirmar</Text>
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
  card: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 10 },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  alertIcon: { width: 44, height: 44, borderRadius: 22, justifyContent: "center", alignItems: "center" },
  disputeId: { fontSize: 11, fontFamily: "DMSans_400Regular" },
  disputeAmount: { fontSize: 18, fontFamily: "Syne_700Bold" },
  statusPill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  statusPillText: { fontSize: 10, fontFamily: "Syne_700Bold" },
  partiesBox: { borderRadius: 10, borderWidth: 1, padding: 10, gap: 6 },
  partyRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  partyLabel: { fontSize: 12, fontFamily: "DMSans_400Regular" },
  partyName: { fontSize: 13, fontFamily: "DMSans_600SemiBold" },
  reasonBox: { borderRadius: 10, borderWidth: 1, padding: 10 },
  reasonLabel: { fontSize: 11, fontFamily: "DMSans_400Regular", marginBottom: 2 },
  reasonText: { fontSize: 13, fontFamily: "DMSans_400Regular" },
  evidenceCount: { fontSize: 13, fontFamily: "DMSans_500Medium" },
  dateText: { fontSize: 11, fontFamily: "DMSans_400Regular" },
  resolveBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    paddingVertical: 12, borderRadius: 12, gap: 6,
  },
  resolveBtnText: { fontSize: 14, fontFamily: "DMSans_600SemiBold", color: "#fff" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "flex-end" },
  modalBox: {
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    borderWidth: 1, padding: 24, gap: 12,
  },
  modalTitle: { fontSize: 18, fontFamily: "DMSans_600SemiBold" },
  modalSub: { fontSize: 13, fontFamily: "DMSans_400Regular" },
  sectionLabel: { fontSize: 14, fontFamily: "DMSans_600SemiBold", marginTop: 4 },
  resolutionOptions: { gap: 8 },
  resolutionBtn: {
    flexDirection: "row", alignItems: "center", gap: 10,
    padding: 12, borderRadius: 12, borderWidth: 1.5,
  },
  resolutionTitle: { fontSize: 14, fontFamily: "DMSans_600SemiBold" },
  resolutionSub: { fontSize: 12, fontFamily: "DMSans_400Regular" },
  input: {
    borderWidth: 1, borderRadius: 12, padding: 12,
    fontSize: 14, fontFamily: "DMSans_400Regular",
    minHeight: 80, textAlignVertical: "top",
  },
  modalActions: { flexDirection: "row", gap: 10, marginTop: 4 },
  cancelBtn: { flex: 1, alignItems: "center", paddingVertical: 14, borderRadius: 12, borderWidth: 1 },
  cancelBtnText: { fontSize: 15, fontFamily: "DMSans_500Medium" },
  confirmBtn: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 14, borderRadius: 12 },
  confirmBtnText: { fontSize: 15, fontFamily: "DMSans_600SemiBold", color: "#fff" },
});
