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
import { useGetAdminUsers, useBanUser } from "@workspace/api-client-react";

const BADGE_COLORS: Record<string, string> = {
  legendary: "#F59E0B",
  diamond: "#06B6D4",
  gold: "#EAB308",
  silver: "#94A3B8",
  bronze: "#B45309",
  none: "#6B7280",
};

const STATUS_COLORS: Record<string, string> = {
  approved: "#22C55E",
  pending: "#F59E0B",
  rejected: "#EF4444",
  banned: "#7F1D1D",
};

export default function AdminUsersScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const paddingTop = insets.top + (Platform.OS === "web" ? 67 : 0);

  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [banModal, setBanModal] = useState<{ visible: boolean; userId: string; name: string }>({
    visible: false, userId: "", name: "",
  });
  const [banReason, setBanReason] = useState("");

  const { data, isLoading, refetch, isRefetching } = useGetAdminUsers({ search: query || undefined, limit: 30 });

  const { mutate: banUser, isPending: banning } = useBanUser({
    mutation: {
      onSuccess: () => {
        setBanModal({ visible: false, userId: "", name: "" });
        setBanReason("");
        Alert.alert("Banido", "Usuário banido permanentemente.");
        refetch();
      },
      onError: () => Alert.alert("Erro", "Não foi possível banir o usuário."),
    },
  });

  const handleBanConfirm = () => {
    if (!banReason.trim()) {
      Alert.alert("Atenção", "Informe o motivo do banimento.");
      return;
    }
    banUser({ id: banModal.userId, data: { reason: banReason } });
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
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>Gerenciar Usuários</Text>
      </View>

      {/* Search bar */}
      <View style={[styles.searchBar, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
        <Feather name="search" size={16} color={colors.mutedForeground} />
        <TextInput
          style={[styles.searchInput, { color: colors.foreground }]}
          placeholder="Buscar por nome, telefone ou CPF..."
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

      {isLoading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 32 }}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={colors.primary} />}
        >
          <Text style={[styles.resultCount, { color: colors.mutedForeground }]}>
            {data?.total ?? 0} usuários encontrados
          </Text>

          {users.map((user) => (
            <View key={user.id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.cardHeader}>
                <View style={[styles.avatar, { backgroundColor: colors.secondary }]}>
                  <Feather name="user" size={20} color={colors.mutedForeground} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.nameRow}>
                    <Text style={[styles.userName, { color: colors.foreground }]}>{user.name}</Text>
                    {user.isPremium && (
                      <View style={[styles.premiumTag, { backgroundColor: colors.accent }]}>
                        <Text style={styles.premiumTagText}>PREMIUM</Text>
                      </View>
                    )}
                  </View>
                  <Text style={[styles.userMeta, { color: colors.mutedForeground }]}>📱 {user.phone}</Text>
                  <Text style={[styles.userMeta, { color: colors.mutedForeground }]}>🪪 {user.cpf}</Text>
                </View>
                <View style={[styles.statusDot, { backgroundColor: STATUS_COLORS[user.verificationStatus] ?? "#6B7280" }]} />
              </View>

              <View style={styles.statsRow}>
                <View style={[styles.statPill, { backgroundColor: colors.secondary }]}>
                  <Text style={[styles.statPillText, { color: colors.mutedForeground }]}>
                    XP {user.xp ?? 0}
                  </Text>
                </View>
                <View style={[styles.statPill, { backgroundColor: BADGE_COLORS[user.sellerBadge ?? "none"] + "22" }]}>
                  <Text style={[styles.statPillText, { color: BADGE_COLORS[user.sellerBadge ?? "none"] }]}>
                    {(user.sellerBadge ?? "none").toUpperCase()}
                  </Text>
                </View>
                <View style={[styles.statPill, { backgroundColor: colors.secondary }]}>
                  <Text style={[styles.statPillText, { color: colors.mutedForeground }]}>
                    {user.verificationStatus?.toUpperCase()}
                  </Text>
                </View>
              </View>

              {user.verificationStatus !== "banned" && (
                <TouchableOpacity
                  style={[styles.banBtn, { borderColor: colors.destructive }]}
                  onPress={() => setBanModal({ visible: true, userId: user.id, name: user.name })}
                >
                  <Feather name="slash" size={14} color={colors.destructive} />
                  <Text style={[styles.banBtnText, { color: colors.destructive }]}>Banir permanentemente</Text>
                </TouchableOpacity>
              )}
              {user.verificationStatus === "banned" && (
                <View style={[styles.bannedTag, { backgroundColor: "#7F1D1D" }]}>
                  <Feather name="slash" size={12} color="#fff" />
                  <Text style={styles.bannedTagText}>BANIDO</Text>
                </View>
              )}
            </View>
          ))}

          {users.length === 0 && !isLoading && (
            <View style={styles.emptyState}>
              <Feather name="users" size={40} color={colors.mutedForeground} />
              <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>Nenhum usuário encontrado</Text>
            </View>
          )}
        </ScrollView>
      )}

      {/* Ban modal */}
      <Modal visible={banModal.visible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.destructive }]}>
              ⚠️ Banir {banModal.name}
            </Text>
            <Text style={[styles.modalSub, { color: colors.mutedForeground }]}>
              Esta ação é permanente. O CPF e telefone serão bloqueados e o usuário não poderá criar nova conta.
            </Text>
            <TextInput
              style={[styles.input, { borderColor: colors.border, color: colors.foreground, backgroundColor: colors.secondary }]}
              placeholder="Motivo do banimento..."
              placeholderTextColor={colors.mutedForeground}
              value={banReason}
              onChangeText={setBanReason}
              multiline
              numberOfLines={3}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.cancelBtn, { borderColor: colors.border }]}
                onPress={() => { setBanModal({ visible: false, userId: "", name: "" }); setBanReason(""); }}
              >
                <Text style={[styles.cancelBtnText, { color: colors.foreground }]}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmBtn, { backgroundColor: colors.destructive }]}
                onPress={handleBanConfirm}
                disabled={banning}
              >
                {banning ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.confirmBtnText}>Banir</Text>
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
  searchBar: {
    flexDirection: "row", alignItems: "center", gap: 10,
    marginHorizontal: 16, marginTop: 12, marginBottom: 4,
    paddingHorizontal: 14, paddingVertical: 10,
    borderRadius: 12, borderWidth: 1,
  },
  searchInput: { flex: 1, fontSize: 14, fontFamily: "DMSans_400Regular" },
  resultCount: { fontSize: 13, fontFamily: "DMSans_400Regular", marginBottom: 4 },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 10 },
  cardHeader: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  avatar: { width: 44, height: 44, borderRadius: 22, justifyContent: "center", alignItems: "center" },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
  userName: { fontSize: 15, fontFamily: "DMSans_600SemiBold" },
  premiumTag: {
    paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4,
  },
  premiumTagText: { fontSize: 9, fontFamily: "Syne_700Bold", color: "#fff" },
  userMeta: { fontSize: 12, fontFamily: "DMSans_400Regular", marginTop: 1 },
  statusDot: { width: 10, height: 10, borderRadius: 5, marginTop: 4 },
  statsRow: { flexDirection: "row", gap: 6, flexWrap: "wrap" },
  statPill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  statPillText: { fontSize: 11, fontFamily: "DMSans_600SemiBold" },
  banBtn: {
    flexDirection: "row", alignItems: "center", gap: 6,
    paddingVertical: 10, paddingHorizontal: 14,
    borderRadius: 10, borderWidth: 1, alignSelf: "flex-start",
  },
  banBtnText: { fontSize: 13, fontFamily: "DMSans_500Medium" },
  bannedTag: {
    flexDirection: "row", alignItems: "center", gap: 4,
    paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: 8, alignSelf: "flex-start",
  },
  bannedTagText: { fontSize: 11, fontFamily: "Syne_700Bold", color: "#fff" },
  emptyState: { alignItems: "center", gap: 12, padding: 40 },
  emptyText: { fontSize: 14, fontFamily: "DMSans_400Regular" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "flex-end" },
  modalBox: {
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    borderWidth: 1, padding: 24, gap: 12,
  },
  modalTitle: { fontSize: 18, fontFamily: "DMSans_600SemiBold" },
  modalSub: { fontSize: 13, fontFamily: "DMSans_400Regular" },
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
