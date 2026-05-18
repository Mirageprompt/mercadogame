import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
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
  useGetVerificationQueue,
  useApproveVerification,
  useRejectVerification,
} from "@workspace/api-client-react";

export default function AdminVerificationsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const paddingTop = insets.top + (Platform.OS === "web" ? 67 : 0);

  const [rejectModal, setRejectModal] = useState<{ visible: boolean; userId: string; name: string }>({
    visible: false,
    userId: "",
    name: "",
  });
  const [rejectReason, setRejectReason] = useState("");
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);

  const { data, isLoading, refetch, isRefetching } = useGetVerificationQueue({
    limit: 50,
    expressFirst: true,
  });

  const { mutate: approve, isPending: approving } = useApproveVerification({
    mutation: {
      onSuccess: () => {
        Alert.alert("✅ Aprovado", "Usuário aprovado com sucesso!");
        refetch();
      },
      onError: () => Alert.alert("Erro", "Não foi possível aprovar o usuário."),
    },
  });

  const { mutate: reject, isPending: rejecting } = useRejectVerification({
    mutation: {
      onSuccess: () => {
        setRejectModal({ visible: false, userId: "", name: "" });
        setRejectReason("");
        Alert.alert("Reprovado", "Usuário reprovado.");
        refetch();
      },
      onError: () => Alert.alert("Erro", "Não foi possível reprovar o usuário."),
    },
  });

  const handleApprove = (userId: string, name: string) => {
    Alert.alert(
      "Aprovar usuário",
      `Confirmar aprovação de ${name}?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Aprovar",
          onPress: () => approve({ userId }),
        },
      ]
    );
  };

  const handleRejectConfirm = () => {
    if (!rejectReason.trim()) {
      Alert.alert("Atenção", "Informe o motivo da reprovação.");
      return;
    }
    reject({ userId: rejectModal.userId, data: { reason: rejectReason } });
  };

  const users = data?.users ?? [];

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
          Fila de Verificação
        </Text>
        <View style={[styles.countBadge, { backgroundColor: colors.destructive }]}>
          <Text style={styles.countText}>{data?.total ?? 0}</Text>
        </View>
      </View>

      {isLoading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />
      ) : users.length === 0 ? (
        <View style={styles.emptyState}>
          <Feather name="check-circle" size={48} color={colors.primary} />
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>Tudo em dia!</Text>
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
            Nenhum usuário aguardando verificação.
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={colors.primary} />}
        >
          {users.map((user) => (
            <View
              key={user.id}
              style={[styles.card, { backgroundColor: colors.card, borderColor: user.isExpressVerification ? colors.accent : colors.border }]}
            >
              {user.isExpressVerification && (
                <View style={[styles.expressBadge, { backgroundColor: colors.accent }]}>
                  <Feather name="zap" size={10} color="#fff" />
                  <Text style={styles.expressBadgeText}>EXPRESSO</Text>
                </View>
              )}

              <View style={styles.userInfo}>
                <View style={[styles.avatar, { backgroundColor: colors.secondary }]}>
                  <Feather name="user" size={24} color={colors.mutedForeground} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.userName, { color: colors.foreground }]}>{user.name}</Text>
                  <Text style={[styles.userDetail, { color: colors.mutedForeground }]}>
                    📱 {user.phone}
                  </Text>
                  <Text style={[styles.userDetail, { color: colors.mutedForeground }]}>
                    🪪 {user.cpf}
                  </Text>
                  <Text style={[styles.userDate, { color: colors.mutedForeground }]}>
                    {new Date(user.createdAt).toLocaleDateString("pt-BR", {
                      day: "2-digit", month: "2-digit", year: "numeric",
                      hour: "2-digit", minute: "2-digit",
                    })}
                  </Text>
                </View>
              </View>

              {user.cardPhotoUrl ? (
                <TouchableOpacity onPress={() => setSelectedPhoto(user.cardPhotoUrl!)}>
                  <Image
                    source={{ uri: user.cardPhotoUrl }}
                    style={[styles.cardPhoto, { borderColor: colors.border }]}
                    resizeMode="cover"
                  />
                  <Text style={[styles.photoHint, { color: colors.mutedForeground }]}>
                    Toque para ampliar
                  </Text>
                </TouchableOpacity>
              ) : (
                <View style={[styles.noPhoto, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
                  <Feather name="image" size={24} color={colors.mutedForeground} />
                  <Text style={[styles.noPhotoText, { color: colors.mutedForeground }]}>Sem foto</Text>
                </View>
              )}

              <View style={styles.actions}>
                <TouchableOpacity
                  style={[styles.rejectBtn, { borderColor: colors.destructive }]}
                  onPress={() => setRejectModal({ visible: true, userId: user.id, name: user.name })}
                  disabled={approving || rejecting}
                >
                  <Feather name="x" size={16} color={colors.destructive} />
                  <Text style={[styles.rejectBtnText, { color: colors.destructive }]}>Reprovar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.approveBtn, { backgroundColor: colors.primary }]}
                  onPress={() => handleApprove(user.id, user.name)}
                  disabled={approving || rejecting}
                >
                  <Feather name="check" size={16} color="#fff" />
                  <Text style={styles.approveBtnText}>Aprovar</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </ScrollView>
      )}

      {/* Photo fullscreen modal */}
      <Modal visible={!!selectedPhoto} transparent animationType="fade">
        <TouchableOpacity
          style={styles.photoModal}
          onPress={() => setSelectedPhoto(null)}
          activeOpacity={1}
        >
          {selectedPhoto && (
            <Image
              source={{ uri: selectedPhoto }}
              style={styles.photoFull}
              resizeMode="contain"
            />
          )}
          <View style={styles.closeBtn}>
            <Feather name="x" size={24} color="#fff" />
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Reject reason modal */}
      <Modal visible={rejectModal.visible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.rejectModalBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.rejectModalTitle, { color: colors.foreground }]}>
              Reprovar {rejectModal.name}
            </Text>
            <Text style={[styles.rejectModalSub, { color: colors.mutedForeground }]}>
              Informe o motivo que será enviado ao usuário via notificação.
            </Text>
            <TextInput
              style={[styles.rejectInput, { borderColor: colors.border, color: colors.foreground, backgroundColor: colors.secondary }]}
              placeholder="Ex: Foto ilegível, cartão incorreto..."
              placeholderTextColor={colors.mutedForeground}
              value={rejectReason}
              onChangeText={setRejectReason}
              multiline
              numberOfLines={3}
            />
            <View style={styles.rejectModalActions}>
              <TouchableOpacity
                style={[styles.cancelBtn, { borderColor: colors.border }]}
                onPress={() => { setRejectModal({ visible: false, userId: "", name: "" }); setRejectReason(""); }}
              >
                <Text style={[styles.cancelBtnText, { color: colors.foreground }]}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmRejectBtn, { backgroundColor: colors.destructive }]}
                onPress={handleRejectConfirm}
                disabled={rejecting}
              >
                {rejecting ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.confirmRejectText}>Confirmar</Text>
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
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    gap: 12,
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
  card: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 12, overflow: "hidden" },
  expressBadge: {
    flexDirection: "row", alignItems: "center", gap: 4,
    alignSelf: "flex-start", paddingHorizontal: 8, paddingVertical: 3,
    borderRadius: 6, marginBottom: -4,
  },
  expressBadgeText: { fontSize: 9, fontFamily: "Syne_700Bold", color: "#fff" },
  userInfo: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  avatar: { width: 48, height: 48, borderRadius: 24, justifyContent: "center", alignItems: "center" },
  userName: { fontSize: 16, fontFamily: "DMSans_600SemiBold", marginBottom: 2 },
  userDetail: { fontSize: 13, fontFamily: "DMSans_400Regular", marginBottom: 1 },
  userDate: { fontSize: 11, fontFamily: "DMSans_400Regular", marginTop: 2 },
  cardPhoto: { width: "100%", height: 180, borderRadius: 12, borderWidth: 1 },
  photoHint: { fontSize: 11, fontFamily: "DMSans_400Regular", textAlign: "center", marginTop: 4 },
  noPhoto: {
    width: "100%", height: 100, borderRadius: 12, borderWidth: 1,
    justifyContent: "center", alignItems: "center", gap: 8,
  },
  noPhotoText: { fontSize: 13, fontFamily: "DMSans_400Regular" },
  actions: { flexDirection: "row", gap: 10 },
  rejectBtn: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center",
    paddingVertical: 12, borderRadius: 12, borderWidth: 1.5, gap: 6,
  },
  rejectBtnText: { fontSize: 14, fontFamily: "DMSans_600SemiBold" },
  approveBtn: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center",
    paddingVertical: 12, borderRadius: 12, gap: 6,
  },
  approveBtnText: { fontSize: 14, fontFamily: "DMSans_600SemiBold", color: "#fff" },
  photoModal: {
    flex: 1, backgroundColor: "rgba(0,0,0,0.95)",
    justifyContent: "center", alignItems: "center",
  },
  photoFull: { width: "95%", height: "80%" },
  closeBtn: {
    position: "absolute", top: 50, right: 20,
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.2)",
    justifyContent: "center", alignItems: "center",
  },
  modalOverlay: {
    flex: 1, backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-end",
  },
  rejectModalBox: {
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    borderWidth: 1, padding: 24, gap: 12,
  },
  rejectModalTitle: { fontSize: 18, fontFamily: "DMSans_600SemiBold" },
  rejectModalSub: { fontSize: 13, fontFamily: "DMSans_400Regular" },
  rejectInput: {
    borderWidth: 1, borderRadius: 12, padding: 12,
    fontSize: 14, fontFamily: "DMSans_400Regular", minHeight: 80,
    textAlignVertical: "top",
  },
  rejectModalActions: { flexDirection: "row", gap: 10, marginTop: 4 },
  cancelBtn: {
    flex: 1, alignItems: "center", paddingVertical: 14,
    borderRadius: 12, borderWidth: 1,
  },
  cancelBtnText: { fontSize: 15, fontFamily: "DMSans_500Medium" },
  confirmRejectBtn: {
    flex: 1, alignItems: "center", justifyContent: "center",
    paddingVertical: 14, borderRadius: 12,
  },
  confirmRejectText: { fontSize: 15, fontFamily: "DMSans_600SemiBold", color: "#fff" },
});
