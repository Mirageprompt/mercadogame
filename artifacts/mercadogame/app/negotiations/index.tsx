import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Platform,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/contexts/AuthContext";
import { useGetMyNegotiations } from "@workspace/api-client-react";
import type { Negotiation } from "@workspace/api-client-react";

const STATUS_LABELS: Record<string, { label: string; color: string; icon: string }> = {
  pending_acceptance: { label: "Aguardando vendedor", color: "#F59E0B", icon: "clock" },
  accepted: { label: "Aceito – Pague o PIX", color: "#3B82F6", icon: "credit-card" },
  pix_pending: { label: "PIX pendente", color: "#3B82F6", icon: "credit-card" },
  pix_confirmed: { label: "PIX confirmado", color: "#8B5CF6", icon: "check-circle" },
  proof_sent: { label: "Prova enviada", color: "#06B6D4", icon: "image" },
  confirmed: { label: "Confirmado", color: "#10B981", icon: "check-circle" },
  completed: { label: "Concluído", color: "#10B981", icon: "award" },
  cancelled: { label: "Cancelado", color: "#6B7280", icon: "x-circle" },
  disputed: { label: "Em disputa", color: "#EF4444", icon: "alert-circle" },
  dispute_resolved: { label: "Disputa encerrada", color: "#6B7280", icon: "check" },
};

type RoleTab = "buyer" | "seller";

function NegotiationCard({ item, role, colors }: { item: Negotiation; role: RoleTab; colors: any }) {
  const router = useRouter();
  const statusInfo = STATUS_LABELS[item.status] ?? { label: item.status, color: "#6B7280", icon: "help-circle" };
  const counterpart = role === "buyer" ? item.seller : item.buyer;
  const counterLabel = role === "buyer" ? "Vendedor" : "Comprador";

  return (
    <TouchableOpacity
      style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
      onPress={() => router.push(`/negotiations/${item.id}`)}
      activeOpacity={0.75}
    >
      {/* Status badge */}
      <View style={[styles.statusBadge, { backgroundColor: `${statusInfo.color}20` }]}>
        <Feather name={statusInfo.icon as any} size={13} color={statusInfo.color} />
        <Text style={[styles.statusText, { color: statusInfo.color }]}>{statusInfo.label}</Text>
      </View>

      {/* Main row */}
      <View style={styles.cardRow}>
        <View style={styles.cardInfo}>
          <Text style={[styles.cardTitle, { color: colors.foreground }]} numberOfLines={2}>
            {item.listing?.title ?? `Negociação #${item.id.slice(0, 6)}`}
          </Text>
          <Text style={[styles.cardAmount, { color: colors.primary }]}>
            R$ {Number(item.amount).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
          </Text>
          {counterpart?.name && (
            <Text style={[styles.cardMeta, { color: colors.mutedForeground }]}>
              {counterLabel}: {counterpart.name}
            </Text>
          )}
          <Text style={[styles.cardDate, { color: colors.mutedForeground }]}>
            {new Date(item.createdAt).toLocaleDateString("pt-BR", {
              day: "2-digit",
              month: "short",
              year: "numeric",
            })}
          </Text>
        </View>
        <Feather name="chevron-right" size={20} color={colors.mutedForeground} />
      </View>
    </TouchableOpacity>
  );
}

export default function NegotiationsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<RoleTab>("buyer");

  const { data, isLoading, refetch, isRefetching } = useGetMyNegotiations({
    role: activeTab,
    limit: 30,
  });

  const negotiations = data?.negotiations ?? [];
  const paddingTop = insets.top + (Platform.OS === "web" ? 67 : 0);
  const paddingBottom = insets.bottom + (Platform.OS === "web" ? 84 : 80);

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
        <View style={styles.headerRow}>
          <TouchableOpacity
            style={[styles.backBtn, { backgroundColor: colors.secondary }]}
            onPress={() => router.back()}
          >
            <Feather name="arrow-left" size={20} color={colors.foreground} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.foreground }]}>
            Negociações
          </Text>
          <View style={{ width: 40 }} />
        </View>

        {/* Role tabs */}
        <View style={[styles.tabsRow, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
          {(["buyer", "seller"] as const).map((tab) => (
            <TouchableOpacity
              key={tab}
              style={[
                styles.tab,
                activeTab === tab && { backgroundColor: colors.primary },
              ]}
              onPress={() => setActiveTab(tab)}
            >
              <Feather
                name={tab === "buyer" ? "shopping-cart" : "package"}
                size={14}
                color={activeTab === tab ? colors.primaryForeground : colors.mutedForeground}
              />
              <Text
                style={[
                  styles.tabText,
                  { color: activeTab === tab ? colors.primaryForeground : colors.mutedForeground },
                ]}
              >
                {tab === "buyer" ? "Comprando" : "Vendendo"}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {isLoading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : negotiations.length === 0 ? (
        <View style={styles.emptyState}>
          <View style={[styles.emptyIcon, { backgroundColor: colors.secondary }]}>
            <Feather
              name={activeTab === "buyer" ? "shopping-cart" : "package"}
              size={36}
              color={colors.mutedForeground}
            />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
            {activeTab === "buyer" ? "Nenhuma compra" : "Nenhuma venda"}
          </Text>
          <Text style={[styles.emptySubtitle, { color: colors.mutedForeground }]}>
            {activeTab === "buyer"
              ? "Suas negociações como comprador aparecerão aqui"
              : "Suas negociações como vendedor aparecerão aqui"}
          </Text>
        </View>
      ) : (
        <FlatList
          data={negotiations}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.listContent, { paddingBottom }]}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={refetch}
              tintColor={colors.primary}
            />
          }
          renderItem={({ item }) => (
            <NegotiationCard item={item} role={activeTab} colors={colors} />
          )}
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
    gap: 12,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: { fontSize: 20, fontFamily: "Syne_700Bold" },
  tabsRow: {
    flexDirection: "row",
    borderRadius: 12,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  tab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    borderRadius: 9,
    gap: 6,
  },
  tabText: { fontSize: 13, fontFamily: "DMSans_600SemiBold" },
  centered: { flex: 1, justifyContent: "center", alignItems: "center" },
  emptyState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
    padding: 32,
  },
  emptyIcon: {
    width: 80,
    height: 80,
    borderRadius: 24,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyTitle: { fontSize: 18, fontFamily: "DMSans_600SemiBold" },
  emptySubtitle: {
    fontSize: 14,
    fontFamily: "DMSans_400Regular",
    textAlign: "center",
    lineHeight: 22,
  },
  listContent: { padding: 16, gap: 12 },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    gap: 5,
  },
  statusText: { fontSize: 12, fontFamily: "DMSans_600SemiBold" },
  cardRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  cardInfo: { flex: 1, gap: 3 },
  cardTitle: { fontSize: 15, fontFamily: "DMSans_600SemiBold", lineHeight: 21 },
  cardAmount: { fontSize: 18, fontFamily: "Syne_700Bold" },
  cardMeta: { fontSize: 13, fontFamily: "DMSans_400Regular" },
  cardDate: { fontSize: 12, fontFamily: "DMSans_400Regular", marginTop: 2 },
});
