import React from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Platform,
  SectionList,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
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

const CATEGORY_LABELS: Record<string, string> = {
  car: "Carro",
  property: "Imóvel",
  kk: "KK",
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

  // Separar em comprando / vendendo
  const comprando = negotiations.filter((n) => (n as any).buyerId === user?.id);
  const vendendo  = negotiations.filter((n) => (n as any).sellerId === user?.id);

  const sections = [
    ...(comprando.length > 0 ? [{ title: "Comprando", icon: "shopping-bag", data: comprando }] : []),
    ...(vendendo.length  > 0 ? [{ title: "Vendendo",  icon: "tag",          data: vendendo  }] : []),
  ];

  function renderItem({ item }: { item: any }) {
    const isBuyer = item.buyerId === user?.id;
    const statusColor = STATUS_COLORS[item.status] ?? colors.primary;
    const statusLabel = STATUS_LABELS[item.status] ?? item.status;
    const statusIcon  = STATUS_ICONS[item.status]  ?? "circle";
    const hasCounterOffer = !!item.counterOfferAmount;

    // Dados do outro participante e do listing
    const otherPerson = isBuyer ? item.seller : item.buyer;
    const listing     = item.listing as { title?: string; listingCode?: string; category?: string } | null;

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
          {/* Linha 1: nome da pessoa + tempo */}
          <View style={styles.row}>
            <View style={styles.personRow}>
              <Feather
                name={isBuyer ? "package" : "shopping-cart"}
                size={12}
                color={colors.mutedForeground}
              />
              <Text style={[styles.personName, { color: colors.foreground }]}>
                {otherPerson?.name ?? (isBuyer ? "Vendedor" : "Comprador")}
              </Text>
            </View>
            <Text style={[styles.timeAgo, { color: colors.mutedForeground }]}>
              {getLastActivity(item)}
            </Text>
          </View>

          {/* Linha 2: título do anúncio */}
          {listing?.title ? (
            <Text style={[styles.listingTitle, { color: colors.foreground }]} numberOfLines={1}>
              {listing.title}
            </Text>
          ) : (
            <Text style={[styles.listingTitle, { color: colors.mutedForeground }]}>
              Item não identificado
            </Text>
          )}

          {/* Linha 3: ID do produto + categoria */}
          <View style={styles.row}>
            {listing?.listingCode && (
              <View style={[styles.codePill, { backgroundColor: colors.secondary }]}>
                <Text style={[styles.codeText, { color: colors.mutedForeground }]}>
                  {listing.listingCode}
                </Text>
              </View>
            )}
            {listing?.category && (
              <View style={[styles.catPill, { backgroundColor: colors.secondary }]}>
                <Text style={[styles.catText, { color: colors.mutedForeground }]}>
                  {CATEGORY_LABELS[listing.category] ?? listing.category}
                </Text>
              </View>
            )}
          </View>

          {/* Linha 4: status + valor */}
          <View style={[styles.row, { marginTop: 2 }]}>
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
              <Text style={styles.counterBadgeText}>Contra-proposta pendente</Text>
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
            {negotiations.length > 0
              ? `${comprando.length} comprando · ${vendendo.length} vendendo`
              : "Suas negociações"}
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
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingBottom, paddingHorizontal: 16, paddingTop: 12 }}
          onRefresh={refetch}
          refreshing={isLoading}
          stickySectionHeadersEnabled={false}
          renderSectionHeader={({ section }) => (
            <View style={[styles.sectionHeader, { borderBottomColor: colors.border }]}>
              <Feather name={section.icon as any} size={14} color={colors.primary} />
              <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
                {section.title}
              </Text>
              <View style={[styles.sectionCount, { backgroundColor: colors.primary + "20" }]}>
                <Text style={[styles.sectionCountText, { color: colors.primary }]}>
                  {section.data.length}
                </Text>
              </View>
            </View>
          )}
          renderItem={renderItem}
          SectionSeparatorComponent={() => <View style={{ height: 8 }} />}
          ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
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

  // Section header
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingBottom: 10,
    paddingTop: 4,
  },
  sectionTitle: { fontSize: 14, fontFamily: "Syne_700Bold", flex: 1 },
  sectionCount: {
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  sectionCountText: { fontSize: 12, fontFamily: "DMSans_700Bold" },

  // Card
  card: {
    flexDirection: "row",
    alignItems: "flex-start",
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 2,
  },
  info: { flex: 1, gap: 5 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  personRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  personName: { fontSize: 14, fontFamily: "DMSans_600SemiBold" },
  timeAgo: { fontSize: 11, fontFamily: "DMSans_400Regular" },
  listingTitle: { fontSize: 13, fontFamily: "DMSans_500Medium" },

  // Pills
  codePill: {
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  codeText: { fontSize: 10, fontFamily: "DMSans_700Bold", letterSpacing: 0.5 },
  catPill: {
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  catText: { fontSize: 10, fontFamily: "DMSans_400Regular" },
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
