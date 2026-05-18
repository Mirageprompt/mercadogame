import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/contexts/AuthContext";
import { useGetMyNegotiations } from "@workspace/api-client-react";
import { subscribeToUnreadCount } from "@/services/firebase";

export default function ChatScreen() {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const router = useRouter();
  const { user } = useAuth();

  const { data, isLoading, refetch } = useGetMyNegotiations({});
  const [unreadMap, setUnreadMap] = useState<Record<string, number>>({});

  const negotiations = data?.negotiations ?? [];
  const paddingBottom = insets.bottom + (Platform.OS === "web" ? 84 : 80);
  const paddingTop = insets.top + (Platform.OS === "web" ? 67 : 0);

  // ── Subscribe to unread counts per negotiation ───────────────────────────
  useEffect(() => {
    if (!user?.id) return;

    // We subscribe to the full unread node for this user
    // unread/{userId} = { [negotiationId]: count }
    const { getFirebaseDB } = require("@/services/firebase");
    const db = getFirebaseDB();
    if (!db) return;

    const { ref, onValue } = require("firebase/database");
    const unreadRef = ref(db, `unread/${user.id}`);
    const unsub = onValue(unreadRef, (snapshot: any) => {
      const data = snapshot.val() as Record<string, number> | null;
      setUnreadMap(data ?? {});
    });

    return () => unsub();
  }, [user?.id]);

  function getStatusColor(status: string): string {
    switch (status) {
      case "completed": return colors.success;
      case "pending_acceptance": return colors.warning;
      case "pix_pending":
      case "pix_confirmed": return colors.info;
      case "proof_sent": return colors.accent;
      case "disputed": return colors.destructive;
      case "cancelled": return colors.mutedForeground;
      default: return colors.primary;
    }
  }

  function getStatusLabel(status: string): string {
    const labels: Record<string, string> = {
      pending_acceptance: "Aguardando aceite",
      accepted: "Aceito",
      pix_pending: "PIX pendente",
      pix_confirmed: "PIX confirmado",
      proof_sent: "Comprovante enviado",
      confirmed: "Confirmado",
      completed: "Concluído",
      cancelled: "Cancelado",
      disputed: "Em disputa",
      dispute_resolved: "Disputa resolvida",
    };
    return labels[status] ?? status;
  }

  function getLastActivity(item: any): string {
    const ts =
      item.completedAt ??
      item.confirmedAt ??
      item.proofSentAt ??
      item.paidAt ??
      item.acceptedAt ??
      item.createdAt;
    if (!ts) return "";
    const date = new Date(ts);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "Agora";
    if (mins < 60) return `${mins}m atrás`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h atrás`;
    return date.toLocaleDateString("pt-BR");
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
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
        <View>
          <Text style={[styles.title, { color: colors.foreground }]}>Chat</Text>
          <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
            Suas negociações ativas
          </Text>
        </View>
        <TouchableOpacity
          style={[styles.refreshBtn, { backgroundColor: colors.secondary }]}
          onPress={() => refetch()}
        >
          <Feather name="refresh-cw" size={16} color={colors.mutedForeground} />
        </TouchableOpacity>
      </View>

      {negotiations.length === 0 ? (
        <View style={styles.emptyState}>
          <Feather name="message-circle" size={48} color={colors.muted} />
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
            Sem negociações
          </Text>
          <Text style={[styles.emptySubtitle, { color: colors.mutedForeground }]}>
            Quando você comprar ou vender algo, as conversas aparecerão aqui
          </Text>
        </View>
      ) : (
        <FlatList
          data={negotiations}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingBottom, padding: 16, gap: 10 }}
          onRefresh={refetch}
          refreshing={isLoading}
          renderItem={({ item }) => {
            const isBuyer = item.buyerId === user?.id;
            const otherRole = isBuyer ? "Vendedor" : "Comprador";
            const statusColor = getStatusColor(item.status);
            const unreadCount = unreadMap[item.id] ?? 0;

            return (
              <TouchableOpacity
                style={[
                  styles.chatCard,
                  {
                    backgroundColor: colors.card,
                    borderColor: unreadCount > 0 ? colors.primary : colors.border,
                    borderWidth: unreadCount > 0 ? 1.5 : 1,
                  },
                ]}
                onPress={() =>
                  router.push(`/chat/${item.id}` as any)
                }
                activeOpacity={0.75}
              >
                {/* Avatar */}
                <View style={[styles.avatar, { backgroundColor: colors.secondary }]}>
                  <Feather name="user" size={20} color={colors.mutedForeground} />
                  {/* Online dot placeholder */}
                </View>

                {/* Info */}
                <View style={styles.chatInfo}>
                  <View style={styles.chatHeaderRow}>
                    <Text style={[styles.chatName, { color: colors.foreground }]}>
                      {otherRole}
                    </Text>
                    <Text style={[styles.timeAgo, { color: colors.mutedForeground }]}>
                      {getLastActivity(item)}
                    </Text>
                  </View>

                  <Text style={[styles.chatStatus, { color: statusColor }]}>
                    {getStatusLabel(item.status)}
                  </Text>

                  <Text
                    style={[styles.chatAmount, { color: colors.mutedForeground }]}
                    numberOfLines={1}
                  >
                    R$ {Number(item.amount).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                  </Text>
                </View>

                {/* Right side: badge + chevron */}
                <View style={styles.chatRight}>
                  {unreadCount > 0 && (
                    <View style={[styles.badge, { backgroundColor: colors.primary }]}>
                      <Text style={styles.badgeText}>
                        {unreadCount > 99 ? "99+" : unreadCount}
                      </Text>
                    </View>
                  )}
                  <Feather name="chevron-right" size={18} color={colors.mutedForeground} />
                </View>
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
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: { fontSize: 24, fontFamily: "Syne_700Bold" },
  subtitle: { fontSize: 13, fontFamily: "DMSans_400Regular" },
  refreshBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyState: { flex: 1, justifyContent: "center", alignItems: "center", gap: 12 },
  emptyTitle: { fontSize: 17, fontFamily: "DMSans_600SemiBold" },
  emptySubtitle: {
    fontSize: 14,
    fontFamily: "DMSans_400Regular",
    textAlign: "center",
    paddingHorizontal: 32,
  },
  chatCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 12,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: "center",
    alignItems: "center",
  },
  chatInfo: { flex: 1, gap: 2 },
  chatHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  chatName: { fontSize: 15, fontFamily: "DMSans_600SemiBold" },
  timeAgo: { fontSize: 11, fontFamily: "DMSans_400Regular" },
  chatStatus: { fontSize: 12, fontFamily: "DMSans_500Medium" },
  chatAmount: { fontSize: 12, fontFamily: "DMSans_400Regular" },
  chatRight: { alignItems: "center", gap: 6 },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 5,
  },
  badgeText: {
    fontSize: 11,
    fontFamily: "DMSans_700Bold",
    color: "#fff",
  },
});
