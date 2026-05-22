import React from "react";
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
import { LinearGradient } from "expo-linear-gradient";
import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/contexts/AuthContext";
import { useGetMyNegotiations } from "@workspace/api-client-react";

const STATUS_LABELS: Record<string, string> = {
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

const STATUS_COLORS: Record<string, string> = {
  pending_acceptance: "#F59E0B",
  accepted: "#3B82F6",
  pix_pending: "#3B82F6",
  pix_confirmed: "#8B5CF6",
  proof_sent: "#06B6D4",
  confirmed: "#10B981",
  completed: "#10B981",
  cancelled: "#6B7280",
  disputed: "#EF4444",
  dispute_resolved: "#6B7280",
};

const STATUS_ICONS: Record<string, string> = {
  pending_acceptance: "clock",
  accepted: "check-circle",
  pix_pending: "zap",
  pix_confirmed: "shield",
  proof_sent: "image",
  confirmed: "check",
  completed: "award",
  cancelled: "x-circle",
  disputed: "alert-circle",
  dispute_resolved: "check",
};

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

export default function NegociacaoListScreen() {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const router = useRouter();
  const { user } = useAuth();

  const { data, isLoading, refetch } = useGetMyNegotiations({});
  const negotiations = data?.negotiations ?? [];

  const paddingBottom = insets.bottom + (Platform.OS === "web" ? 84 : 80);
  const paddingTop = insets.top + (Platform.OS === "web" ? 67 : 0);

  // Separar: ativas primeiro, depois concluídas/canceladas
  const active = negotiations.filter(
    (n) => !["completed", "cancelled", "dispute_resolved"].includes(n.status),
  );
  const finished = negotiations.filter((n) =>
    ["completed", "cancelled", "dispute_resolved"].includes(n.status),
  );

  function renderItem({ item }: { item: any }) {
    const isBuyer = item.buyerId === user?.id;
    const otherRole = isBuyer ? "Vendedor" : "Comprador";
    const statusColor = STATUS_COLORS[item.status] ?? colors.primary;
    const statusLabel = STATUS_LABELS[item.status] ?? item.status;
    const statusIcon = STATUS_ICONS[item.status] ?? "circle";
    const hasCounterOffer = !!item.counterOfferAmount;

    return (
      <TouchableOpacity
        style={[
          styles.card,
          {
            backgroundColor: colors.card,
            borderColor: hasCounterOffer ? "#7C3AED" : colors.border,
            borderWidth: hasCounterOffer ? 1.5 : 1,
          },
        ]}
        onPress={() => router.push(`/negotiations/${item.id}` as any)}
        activeOpacity={0.75}
      >
        {/* Ícone de status */}
        <View style={[styles.iconWrap, { backgroundColor: statusColor + "20" }]}>
          <Feather name={statusIcon as any} size={20} color={statusColor} />
        </View>

        {/* Info central */}
        <View style={styles.info}>
          <View style={styles.topRow}>
            <Text style={[styles.roleName, { color: colors.foreground }]}>
              {otherRole}
            </Text>
            <Text style={[styles.timeAgo, { color: colors.mutedForeground }]}>
              {getLastActivity(item)}
            </Text>
          </View>

          {/* Título do anúncio se disponível */}
          {item.listing?.title && (
            <Text
              style={[styles.listingTitle, { color: colors.mutedForeground }]}
              numberOfLines={1}
            >
              {item.listing.title}
            </Text>
          )}

          <View style={styles.bottomRow}>
            <View style={[styles.statusPill, { backgroundColor: statusColor + "20" }]}>
              <Text style={[styles.statusText, { color: statusColor }]}>
                {statusLabel}
              </Text>
            </View>
            <Text style={[styles.amount, { color: colors.foreground }]}>
              R$ {Number(item.amount).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </Text>
          </View>

          {/* Badge de contra-proposta */}
          {hasCounterOffer && (
            <View style={styles.counterBadge}>
              <Text style={styles.counterBadgeText}>⚡ Contra-proposta pendente</Text>
            </View>
          )}
        </View>

        <Feather name="chevron-right" size={18} color={colors.mutedForeground} />
      </TouchableOpacity>
    );
  }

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
        <View>
          <Text style={[styles.title, { color: colors.foreground }]}>Negociações</Text>
          <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
            {negotiations.length > 0 ? `${negotiations.length} negociações` : "Suas negociações"}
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
          <View style={[styles.emptyIcon, { backgroundColor: colors.secondary }]}>
            <Feather name="repeat" size={36} color={colors.mutedForeground} />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
            Sem negociações ainda
          </Text>
          <Text style={[styles.emptySubtitle, { color: colors.mutedForeground }]}>
            Quando você comprar ou vender algo no Marketplace, as negociações aparecerão aqui
          </Text>
          <TouchableOpacity
            style={[styles.exploreBtn, { backgroundColor: colors.primary }]}
            onPress={() => router.push("/" as any)}
          >
            <Feather name="shopping-bag" size={16} color={colors.primaryForeground} />
            <Text style={[styles.exploreBtnText, { color: colors.primaryForeground }]}>
              Ir ao Marketplace
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={[...active, ...finished]}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingBottom, padding: 16, gap: 10 }}
          onRefresh={refetch}
          refreshing={isLoading}
          ItemSeparatorComponent={() => null}
          ListHeaderComponent={
            active.length > 0 && finished.length > 0 ? (
              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>
                  ATIVAS
                </Text>
              </View>
            ) : null
          }
          renderItem={renderItem}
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
  emptyState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 32,
  },
  emptyIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyTitle: { fontSize: 18, fontFamily: "Syne_700Bold" },
  emptySubtitle: {
    fontSize: 14,
    fontFamily: "DMSans_400Regular",
    textAlign: "center",
    lineHeight: 20,
  },
  exploreBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 4,
  },
  exploreBtnText: { fontSize: 15, fontFamily: "DMSans_600SemiBold" },
  sectionHeader: { marginBottom: 6 },
  sectionLabel: {
    fontSize: 11,
    fontFamily: "DMSans_700Bold",
    letterSpacing: 1.2,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 12,
    marginBottom: 10,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
  },
  info: { flex: 1, gap: 4 },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  roleName: { fontSize: 15, fontFamily: "DMSans_600SemiBold" },
  timeAgo: { fontSize: 11, fontFamily: "DMSans_400Regular" },
  listingTitle: { fontSize: 12, fontFamily: "DMSans_400Regular" },
  bottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 20,
  },
  statusText: { fontSize: 11, fontFamily: "DMSans_600SemiBold" },
  amount: { fontSize: 13, fontFamily: "Syne_700Bold" },
  counterBadge: {
    backgroundColor: "#7C3AED20",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    alignSelf: "flex-start",
  },
  counterBadgeText: {
    fontSize: 11,
    fontFamily: "DMSans_700Bold",
    color: "#7C3AED",
  },
});
