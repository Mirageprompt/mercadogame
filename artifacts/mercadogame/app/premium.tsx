import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/contexts/AuthContext";
import { getApiUrl } from "@/lib/api-url";

interface SubscriptionStatus {
  subscription: {
    id: string;
    plan: string;
    status: "active" | "pending" | "cancelled" | "paused" | "past_due";
    currentPeriodStart: string | null;
    currentPeriodEnd: string | null;
    cancelledAt: string | null;
    createdAt: string;
  } | null;
  isPremium: boolean;
  premiumUntil: string | null;
  price: number;
}

const BENEFITS = [
  {
    icon: "zap" as const,
    title: "Badge ⚡ Exclusivo",
    description: "Destaque-se com o selo Premium visível em todo o app",
  },
  {
    icon: "trending-up" as const,
    title: "Anúncios em Destaque",
    description: "Seus anúncios aparecem no topo das buscas automaticamente",
  },
  {
    icon: "shield" as const,
    title: "Verificação Expressa",
    description: "Sua identidade é verificada em menos de 2 horas",
  },
  {
    icon: "inbox" as const,
    title: "Garagem Prioritária",
    description: "Acesso antecipado aos itens da Garagem antes de todos",
  },
  {
    icon: "star" as const,
    title: "2× XP em Missões",
    description: "Ganhe o dobro de XP ao completar missões semanais",
  },
  {
    icon: "headphones" as const,
    title: "Suporte Prioritário",
    description: "Atendimento preferencial em disputas e dúvidas",
  },
];

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

export default function PremiumScreen() {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const router = useRouter();
  const { user, token, updateUser } = useAuth();

  const [status, setStatus] = useState<SubscriptionStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [subscribing, setSubscribing] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const paddingTop = insets.top + (Platform.OS === "web" ? 16 : 0);

  const fetchStatus = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${getApiUrl()}/api/subscriptions/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json() as SubscriptionStatus;
        setStatus(json);
      }
    } catch {
      // silencioso
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  async function handleSubscribe() {
    if (!token) return;
    setSubscribing(true);
    try {
      const res = await fetch(`${getApiUrl()}/api/subscriptions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ plan: "premium" }),
      });

      const json = await res.json() as {
        paymentUrl?: string | null;
        demo?: boolean;
        message?: string;
        error?: string;
      };

      if (!res.ok) {
        Alert.alert("Erro", "Não foi possível iniciar a assinatura. Tente novamente.");
        return;
      }

      if (json.demo || !json.paymentUrl) {
        Alert.alert(
          "Em breve",
          json.message ?? "O pagamento via Mercado Pago será disponibilizado em breve.",
        );
        return;
      }

      // Abre o Mercado Pago no browser
      const result = await WebBrowser.openBrowserAsync(json.paymentUrl, {
        presentationStyle: WebBrowser.WebBrowserPresentationStyle.FORM_SHEET,
      });

      // Quando voltar, atualiza o status
      if (result.type === "dismiss" || result.type === "cancel") {
        await fetchStatus();
      }
    } catch {
      Alert.alert("Erro", "Não foi possível iniciar a assinatura. Tente novamente.");
    } finally {
      setSubscribing(false);
    }
  }

  async function handleCancel() {
    Alert.alert(
      "Cancelar Premium",
      "Tem certeza? Você perderá o acesso ao Premium ao final do período atual.",
      [
        { text: "Manter Premium", style: "cancel" },
        {
          text: "Cancelar assinatura",
          style: "destructive",
          onPress: async () => {
            setCancelling(true);
            try {
              const res = await fetch(`${getApiUrl()}/api/subscriptions/cancel`, {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` },
              });
              if (res.ok) {
                await updateUser({ premiumUntil: null });
                await fetchStatus();
                Alert.alert("Cancelado", "Sua assinatura foi cancelada.");
              } else {
                Alert.alert("Erro", "Não foi possível cancelar. Tente novamente.");
              }
            } catch {
              Alert.alert("Erro", "Não foi possível cancelar. Tente novamente.");
            } finally {
              setCancelling(false);
            }
          },
        },
      ],
    );
  }

  const isPremium = status?.isPremium ?? false;
  const sub = status?.subscription;
  const price = status?.price ?? 19.90;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: paddingTop + 16, borderBottomColor: colors.border }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Feather name="arrow-left" size={22} color={colors.foreground} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>MercadoGame Premium</Text>
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator color={colors.primary} size="large" />
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 40 }]}
        >
          {/* Hero */}
          <View style={[styles.heroCard, { backgroundColor: `${colors.accent}15`, borderColor: `${colors.accent}30` }]}>
            <View style={styles.heroIconRow}>
              <View style={[styles.heroIcon, { backgroundColor: `${colors.accent}20` }]}>
                <Text style={styles.heroEmoji}>⚡</Text>
              </View>
              {isPremium && (
                <View style={[styles.activeBadge, { backgroundColor: colors.success }]}>
                  <Feather name="check" size={12} color="#fff" />
                  <Text style={styles.activeBadgeText}>ATIVO</Text>
                </View>
              )}
            </View>
            <Text style={[styles.heroTitle, { color: colors.foreground }]}>
              {isPremium ? "Você é Premium! ⚡" : "Seja Premium"}
            </Text>
            <Text style={[styles.heroSub, { color: colors.mutedForeground }]}>
              {isPremium
                ? `Válido até ${status?.premiumUntil ? formatDate(status.premiumUntil) : "—"}`
                : "Acesso completo a todos os recursos exclusivos"}
            </Text>

            {/* Status da assinatura */}
            {sub && (
              <View style={[styles.statusRow, { backgroundColor: `${colors.primary}10`, borderColor: `${colors.primary}20` }]}>
                <View style={[styles.statusDot, {
                  backgroundColor:
                    sub.status === "active" ? colors.success :
                    sub.status === "pending" ? colors.warning : colors.mutedForeground,
                }]} />
                <Text style={[styles.statusText, { color: colors.mutedForeground }]}>
                  {sub.status === "active" ? "Assinatura ativa" :
                   sub.status === "pending" ? "Pagamento pendente" :
                   sub.status === "cancelled" ? "Cancelada" :
                   sub.status === "paused" ? "Pausada" : sub.status}
                </Text>
                {sub.currentPeriodEnd && (
                  <Text style={[styles.statusDate, { color: colors.mutedForeground }]}>
                    · renova {formatDate(sub.currentPeriodEnd)}
                  </Text>
                )}
              </View>
            )}
          </View>

          {/* Price */}
          {!isPremium && (
            <View style={[styles.priceCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.priceRow}>
                <Text style={[styles.currency, { color: colors.mutedForeground }]}>R$</Text>
                <Text style={[styles.priceAmount, { color: colors.foreground }]}>
                  {price.toFixed(2).replace(".", ",")}
                </Text>
                <Text style={[styles.pricePeriod, { color: colors.mutedForeground }]}>/mês</Text>
              </View>
              <Text style={[styles.priceNote, { color: colors.mutedForeground }]}>
                Cancele quando quiser · Sem fidelidade
              </Text>
            </View>
          )}

          {/* Benefits */}
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
            {isPremium ? "Seus benefícios" : "O que você recebe"}
          </Text>
          <View style={[styles.benefitsCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {BENEFITS.map((b, i) => (
              <View key={b.title}>
                {i > 0 && <View style={[styles.divider, { backgroundColor: colors.border }]} />}
                <View style={styles.benefitRow}>
                  <View style={[styles.benefitIcon, { backgroundColor: `${colors.accent}20` }]}>
                    <Feather name={b.icon} size={18} color={colors.accent} />
                  </View>
                  <View style={styles.benefitText}>
                    <Text style={[styles.benefitTitle, { color: colors.foreground }]}>{b.title}</Text>
                    <Text style={[styles.benefitDesc, { color: colors.mutedForeground }]}>{b.description}</Text>
                  </View>
                  {isPremium && <Feather name="check-circle" size={18} color={colors.success} />}
                </View>
              </View>
            ))}
          </View>

          {/* CTA */}
          {!isPremium ? (
            <TouchableOpacity
              style={[styles.ctaBtn, { backgroundColor: colors.accent, opacity: subscribing ? 0.7 : 1 }]}
              onPress={handleSubscribe}
              disabled={subscribing}
            >
              {subscribing ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <>
                  <Text style={styles.ctaBtnText}>⚡ Assinar por R$ {price.toFixed(2).replace(".", ",")}/ mês</Text>
                </>
              )}
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.cancelBtn, { borderColor: colors.destructive, opacity: cancelling ? 0.6 : 1 }]}
              onPress={handleCancel}
              disabled={cancelling}
            >
              {cancelling ? (
                <ActivityIndicator color={colors.destructive} size="small" />
              ) : (
                <Text style={[styles.cancelBtnText, { color: colors.destructive }]}>Cancelar assinatura</Text>
              )}
            </TouchableOpacity>
          )}

          {/* Legal */}
          <Text style={[styles.legal, { color: colors.mutedForeground }]}>
            A assinatura é renovada automaticamente todo mês via Mercado Pago.
            Você pode cancelar a qualquer momento nesta tela.
          </Text>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
    gap: 12,
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 18, fontFamily: "Syne_700Bold" },
  centered: { flex: 1, justifyContent: "center", alignItems: "center" },
  content: { padding: 16, gap: 16 },

  heroCard: { borderRadius: 20, borderWidth: 1, padding: 20, gap: 10 },
  heroIconRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  heroIcon: { width: 56, height: 56, borderRadius: 28, justifyContent: "center", alignItems: "center" },
  heroEmoji: { fontSize: 28 },
  activeBadge: {
    flexDirection: "row", alignItems: "center", gap: 4,
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20,
  },
  activeBadgeText: { fontSize: 11, fontFamily: "Syne_700Bold", color: "#fff" },
  heroTitle: { fontSize: 24, fontFamily: "Syne_700Bold" },
  heroSub: { fontSize: 14, fontFamily: "DMSans_400Regular", lineHeight: 20 },
  statusRow: {
    flexDirection: "row", alignItems: "center", gap: 6,
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1,
    marginTop: 4,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontSize: 12, fontFamily: "DMSans_500Medium" },
  statusDate: { fontSize: 12, fontFamily: "DMSans_400Regular" },

  priceCard: {
    borderRadius: 16, borderWidth: 1, padding: 20,
    alignItems: "center", gap: 6,
  },
  priceRow: { flexDirection: "row", alignItems: "flex-end", gap: 4 },
  currency: { fontSize: 18, fontFamily: "Syne_700Bold", marginBottom: 4 },
  priceAmount: { fontSize: 42, fontFamily: "Syne_700Bold", lineHeight: 48 },
  pricePeriod: { fontSize: 16, fontFamily: "DMSans_400Regular", marginBottom: 6 },
  priceNote: { fontSize: 12, fontFamily: "DMSans_400Regular" },

  sectionTitle: { fontSize: 16, fontFamily: "Syne_700Bold" },
  benefitsCard: { borderRadius: 16, borderWidth: 1, overflow: "hidden" },
  benefitRow: { flexDirection: "row", alignItems: "center", padding: 14, gap: 12 },
  benefitIcon: { width: 40, height: 40, borderRadius: 10, justifyContent: "center", alignItems: "center", flexShrink: 0 },
  benefitText: { flex: 1, gap: 2 },
  benefitTitle: { fontSize: 14, fontFamily: "DMSans_600SemiBold" },
  benefitDesc: { fontSize: 12, fontFamily: "DMSans_400Regular", lineHeight: 17 },
  divider: { height: 1, marginHorizontal: 14 },

  ctaBtn: {
    borderRadius: 16, paddingVertical: 18, alignItems: "center",
    flexDirection: "row", justifyContent: "center", gap: 8,
  },
  ctaBtnText: { fontSize: 16, fontFamily: "Syne_700Bold", color: "#fff" },

  cancelBtn: {
    borderRadius: 14, borderWidth: 1, paddingVertical: 14,
    alignItems: "center",
  },
  cancelBtnText: { fontSize: 15, fontFamily: "DMSans_500Medium" },

  legal: {
    fontSize: 11, fontFamily: "DMSans_400Regular",
    textAlign: "center", lineHeight: 17,
  },
});
