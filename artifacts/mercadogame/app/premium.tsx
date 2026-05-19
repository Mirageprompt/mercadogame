import React, { useEffect, useState, useCallback, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  Platform,
  Modal,
  TextInput,
  Image,
  Clipboard,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/contexts/AuthContext";
import { useXpToast } from "@/contexts/XpToastContext";
import { getApiUrl } from "@/lib/api-url";

// ─── Tipos ────────────────────────────────────────────────────────────────────

interface SubscriptionStatus {
  subscription: {
    id: string;
    plan: string;
    status: "active" | "pending" | "cancelled" | "paused" | "past_due";
    currentPeriodEnd: string | null;
    cancelledAt: string | null;
    createdAt: string;
  } | null;
  isPremium: boolean;
  premiumUntil: string | null;
  price: number;
}

interface PixData {
  paymentId: string;
  qrCodeBase64: string | null;
  copyPaste: string;
  expiresAt: string;
}

// ─── Benefícios ───────────────────────────────────────────────────────────────

const BENEFITS = [
  { icon: "zap" as const,        title: "Badge ⚡ Exclusivo",      description: "Destaque-se com o selo Premium em todo o app" },
  { icon: "trending-up" as const, title: "Anúncios em Destaque",   description: "Seus anúncios aparecem no topo das buscas" },
  { icon: "shield" as const,      title: "Verificação Expressa",   description: "Identidade verificada em menos de 2 horas" },
  { icon: "star" as const,        title: "2× XP em Missões",       description: "Ganhe o dobro de XP ao completar missões semanais" },
  { icon: "inbox" as const,       title: "Garagem Prioritária",    description: "Acesso antecipado aos itens da Garagem" },
  { icon: "headphones" as const,  title: "Suporte Prioritário",    description: "Atendimento preferencial em disputas" },
];

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-BR", {
    day: "2-digit", month: "long", year: "numeric",
  });
}

function detectCardBrand(num: string): { brand: string; mpId: string } {
  const n = num.replace(/\s/g, "");
  if (/^4/.test(n)) return { brand: "Visa", mpId: "visa" };
  if (/^5[1-5]/.test(n)) return { brand: "Mastercard", mpId: "master" };
  if (/^3[47]/.test(n)) return { brand: "Amex", mpId: "amex" };
  if (/^(36|38|30[0-5])/.test(n)) return { brand: "Diners", mpId: "diners" };
  if (/^6(?:011|5)/.test(n)) return { brand: "Discover", mpId: "discover" };
  if (/^(?:50|6[0-9])/.test(n)) return { brand: "Elo", mpId: "elo" };
  if (/^384100|^384140|^384160|^606282|^637095|^637568|^637599|^637609|^637612/.test(n))
    return { brand: "Hipercard", mpId: "hipercard" };
  return { brand: "Cartão", mpId: "" };
}

async function tokenizeCard(params: {
  mpPublicKey: string;
  cardNumber: string;
  expirationMonth: string;
  expirationYear: string;
  cvv: string;
  holderName: string;
  holderCpf: string;
}): Promise<string> {
  const { mpPublicKey, cardNumber, expirationMonth, expirationYear, cvv, holderName, holderCpf } = params;
  const cleanCpf = holderCpf.replace(/\D/g, "");
  const res = await fetch(`https://api.mercadopago.com/v1/card_tokens?public_key=${mpPublicKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      card_number: cardNumber.replace(/\s/g, ""),
      expiration_month: Number(expirationMonth),
      expiration_year: Number(expirationYear),
      security_code: cvv,
      cardholder: {
        name: holderName.trim().toUpperCase(),
        identification: { type: "CPF", number: cleanCpf },
      },
    }),
  });
  if (!res.ok) throw new Error("Falha ao tokenizar cartão");
  const json = await res.json() as { id?: string };
  if (!json.id) throw new Error("Token inválido");
  return json.id;
}

// ─── Modal de Pagamento via Cartão ───────────────────────────────────────────

function CardModal({
  visible, onClose, onSuccess, colors, token, mpPublicKey,
}: {
  visible: boolean;
  onClose: () => void;
  onSuccess: () => void;
  colors: ReturnType<typeof import("@/hooks/useColors").useColors>;
  token: string | null;
  mpPublicKey: string | null;
}) {
  const [cardNumber, setCardNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvv, setCvv] = useState("");
  const [holderName, setHolderName] = useState("");
  const [holderCpf, setHolderCpf] = useState("");
  const [loading, setLoading] = useState(false);
  const apiUrl = getApiUrl();

  const cardBrand = detectCardBrand(cardNumber);

  function formatCardNumber(v: string) {
    const digits = v.replace(/\D/g, "").slice(0, 16);
    return digits.replace(/(.{4})/g, "$1 ").trim();
  }

  function formatExpiry(v: string) {
    const digits = v.replace(/\D/g, "").slice(0, 4);
    if (digits.length >= 3) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
    return digits;
  }

  function formatCpf(v: string) {
    const digits = v.replace(/\D/g, "").slice(0, 11);
    if (digits.length <= 3) return digits;
    if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
    if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
  }

  async function handlePay() {
    if (!mpPublicKey || !token) { Alert.alert("Erro", "Configuração indisponível."); return; }
    const [month, year] = expiry.split("/");
    if (!cardNumber || !month || !year || !cvv || !holderName || !holderCpf) {
      Alert.alert("Atenção", "Preencha todos os campos."); return;
    }
    const fullYear = year!.length === 2 ? `20${year}` : year!;
    setLoading(true);
    try {
      const cardToken = await tokenizeCard({
        mpPublicKey,
        cardNumber,
        expirationMonth: month!,
        expirationYear: fullYear,
        cvv,
        holderName,
        holderCpf,
      });

      const res = await fetch(`${apiUrl}/api/payments/premium-card`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ token: cardToken, paymentMethodId: cardBrand.mpId }),
      });

      if (res.status === 409) {
        Alert.alert("Aviso", "Você já possui Premium ativo.");
        onClose();
        return;
      }
      if (!res.ok) {
        Alert.alert("Erro", "Não foi possível processar o pagamento. Verifique os dados e tente novamente.");
        return;
      }
      onSuccess();
    } catch {
      Alert.alert("Erro", "Não foi possível processar o pagamento. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={cardStyles.overlay}>
        <View style={[cardStyles.box, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={cardStyles.header}>
            <Text style={[cardStyles.title, { color: colors.foreground }]}>Pagar com Cartão</Text>
            <TouchableOpacity onPress={onClose}>
              <Feather name="x" size={22} color={colors.mutedForeground} />
            </TouchableOpacity>
          </View>

          <View style={[cardStyles.priceTag, { backgroundColor: `${colors.accent}15` }]}>
            <Text style={[cardStyles.priceText, { color: colors.accent }]}>⚡ Premium — R$ 19,90/mês</Text>
            <Text style={[cardStyles.priceNote, { color: colors.mutedForeground }]}>Renovação automática todo mês</Text>
          </View>

          <View style={[cardStyles.field, { backgroundColor: colors.background, borderColor: colors.border }]}>
            <Text style={[cardStyles.cardBrand, { color: colors.mutedForeground }]}>{cardBrand.brand}</Text>
            <TextInput
              style={[cardStyles.input, { color: colors.foreground }]}
              placeholder="Número do cartão"
              placeholderTextColor={colors.mutedForeground}
              value={cardNumber}
              onChangeText={(v) => setCardNumber(formatCardNumber(v))}
              keyboardType="numeric"
              maxLength={19}
            />
          </View>

          <View style={cardStyles.row}>
            <View style={[cardStyles.field, cardStyles.half, { backgroundColor: colors.background, borderColor: colors.border }]}>
              <TextInput
                style={[cardStyles.input, { color: colors.foreground }]}
                placeholder="MM/AA"
                placeholderTextColor={colors.mutedForeground}
                value={expiry}
                onChangeText={(v) => setExpiry(formatExpiry(v))}
                keyboardType="numeric"
                maxLength={5}
              />
            </View>
            <View style={[cardStyles.field, cardStyles.half, { backgroundColor: colors.background, borderColor: colors.border }]}>
              <TextInput
                style={[cardStyles.input, { color: colors.foreground }]}
                placeholder="CVV"
                placeholderTextColor={colors.mutedForeground}
                value={cvv}
                onChangeText={(v) => setCvv(v.replace(/\D/g, "").slice(0, 4))}
                keyboardType="numeric"
                secureTextEntry
                maxLength={4}
              />
            </View>
          </View>

          <View style={[cardStyles.field, { backgroundColor: colors.background, borderColor: colors.border }]}>
            <TextInput
              style={[cardStyles.input, { color: colors.foreground }]}
              placeholder="Nome no cartão"
              placeholderTextColor={colors.mutedForeground}
              value={holderName}
              onChangeText={(v) => setHolderName(v.slice(0, 60))}
              autoCapitalize="characters"
              maxLength={60}
            />
          </View>

          <View style={[cardStyles.field, { backgroundColor: colors.background, borderColor: colors.border }]}>
            <TextInput
              style={[cardStyles.input, { color: colors.foreground }]}
              placeholder="CPF do titular"
              placeholderTextColor={colors.mutedForeground}
              value={holderCpf}
              onChangeText={(v) => setHolderCpf(formatCpf(v))}
              keyboardType="numeric"
              maxLength={14}
            />
          </View>

          <TouchableOpacity
            style={[cardStyles.btn, { backgroundColor: colors.accent, opacity: loading ? 0.7 : 1 }]}
            onPress={handlePay}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text style={cardStyles.btnText}>Assinar Premium ⚡</Text>
            )}
          </TouchableOpacity>

          <Text style={[cardStyles.pciNote, { color: colors.mutedForeground }]}>
            🔒 Dados protegidos — tokenização Mercado Pago (PCI DSS)
          </Text>
        </View>
      </View>
    </Modal>
  );
}

const cardStyles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.75)", justifyContent: "flex-end" },
  box: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, padding: 20, gap: 12 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { fontSize: 18, fontFamily: "Syne_700Bold" },
  priceTag: { borderRadius: 12, padding: 12, alignItems: "center", gap: 2 },
  priceText: { fontSize: 15, fontFamily: "Syne_700Bold" },
  priceNote: { fontSize: 11, fontFamily: "DMSans_400Regular" },
  field: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12 },
  row: { flexDirection: "row", gap: 10 },
  half: { flex: 1 },
  cardBrand: { fontSize: 10, fontFamily: "DMSans_500Medium", marginBottom: 2 },
  input: { fontSize: 15, fontFamily: "DMSans_400Regular" },
  btn: { borderRadius: 14, paddingVertical: 16, alignItems: "center" },
  btnText: { fontSize: 16, fontFamily: "Syne_700Bold", color: "#fff" },
  pciNote: { fontSize: 10, fontFamily: "DMSans_400Regular", textAlign: "center" },
});

// ─── Modal PIX ────────────────────────────────────────────────────────────────

function PixModal({
  visible, pix, onClose, colors,
}: {
  visible: boolean;
  pix: PixData | null;
  onClose: () => void;
  colors: ReturnType<typeof import("@/hooks/useColors").useColors>;
}) {
  function handleCopy() {
    if (pix?.copyPaste) {
      Clipboard.setString(pix.copyPaste);
      Alert.alert("Copiado!", "Código PIX copiado. Cole no app do seu banco.");
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={pixStyles.overlay}>
        <View style={[pixStyles.box, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={pixStyles.header}>
            <Text style={[pixStyles.title, { color: colors.foreground }]}>Pague via PIX</Text>
            <TouchableOpacity onPress={onClose}>
              <Feather name="x" size={22} color={colors.mutedForeground} />
            </TouchableOpacity>
          </View>

          <View style={[pixStyles.priceTag, { backgroundColor: "#10B98115" }]}>
            <Text style={[pixStyles.priceText, { color: "#10B981" }]}>R$ 19,90 — 30 dias de Premium</Text>
          </View>

          {pix?.qrCodeBase64 && (
            <View style={pixStyles.qrContainer}>
              <Image
                source={{ uri: `data:image/png;base64,${pix.qrCodeBase64}` }}
                style={pixStyles.qr}
                resizeMode="contain"
              />
            </View>
          )}

          <Text style={[pixStyles.hint, { color: colors.mutedForeground }]}>
            Abra o app do banco → PIX → Ler QR code (ou cole o código abaixo)
          </Text>

          <TouchableOpacity
            style={[pixStyles.copyBtn, { backgroundColor: colors.secondary, borderColor: colors.border }]}
            onPress={handleCopy}
          >
            <Feather name="copy" size={16} color={colors.primary} />
            <Text style={[pixStyles.copyBtnText, { color: colors.primary }]}>Copiar código PIX</Text>
          </TouchableOpacity>

          <Text style={[pixStyles.waitText, { color: colors.mutedForeground }]}>
            ⏳ Aguardando confirmação do pagamento...
          </Text>

          <Text style={[pixStyles.autoNote, { color: colors.mutedForeground }]}>
            Após o pagamento, o Premium é ativado automaticamente em até 1 minuto.
          </Text>
        </View>
      </View>
    </Modal>
  );
}

const pixStyles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.75)", justifyContent: "flex-end" },
  box: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, padding: 20, gap: 14 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { fontSize: 18, fontFamily: "Syne_700Bold" },
  priceTag: { borderRadius: 10, padding: 10, alignItems: "center" },
  priceText: { fontSize: 14, fontFamily: "Syne_700Bold" },
  qrContainer: { alignItems: "center" },
  qr: { width: 200, height: 200 },
  hint: { fontSize: 13, fontFamily: "DMSans_400Regular", textAlign: "center", lineHeight: 19 },
  copyBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: 8, borderRadius: 12, borderWidth: 1, padding: 14,
  },
  copyBtnText: { fontSize: 14, fontFamily: "DMSans_600SemiBold" },
  waitText: { fontSize: 13, fontFamily: "DMSans_500Medium", textAlign: "center" },
  autoNote: { fontSize: 11, fontFamily: "DMSans_400Regular", textAlign: "center", lineHeight: 16 },
});

// ─── Tela Principal ───────────────────────────────────────────────────────────

export default function PremiumScreen() {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const router = useRouter();
  const { user, token, updateUser } = useAuth();
  const { showXpToast } = useXpToast();

  const [status, setStatus] = useState<SubscriptionStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [mpPublicKey, setMpPublicKey] = useState<string | null>(null);

  // Modais de pagamento
  const [cardModalVisible, setCardModalVisible] = useState(false);
  const [pixModalVisible, setPixModalVisible] = useState(false);
  const [pixData, setPixData] = useState<PixData | null>(null);
  const [pixLoading, setPixLoading] = useState(false);

  // Polling após PIX (aguarda webhook ativar premium)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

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
        return json;
      }
    } catch {
      // silencioso
    } finally {
      setLoading(false);
    }
    return null;
  }, [token]);

  // Busca chave pública MP
  useEffect(() => {
    fetch(`${getApiUrl()}/api/payments/config`)
      .then((r) => r.json() as Promise<{ mpPublicKey?: string }>)
      .then((d) => { if (d.mpPublicKey) setMpPublicKey(d.mpPublicKey); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  // Para polling quando desmonta
  useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current); }, []);

  function startPollingForActivation() {
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      const updated = await fetchStatus();
      if (updated?.isPremium) {
        clearInterval(pollRef.current!);
        pollRef.current = null;
        setPixModalVisible(false);
        showXpToast(200, "Premium ativado! ⚡");
        Alert.alert("⚡ Premium ativado!", "Bem-vindo ao MercadoGame Premium! Aproveite todos os benefícios.");
      }
    }, 5000);
  }

  async function handlePixSubscribe() {
    if (!token) return;
    setPixLoading(true);
    try {
      const res = await fetch(`${getApiUrl()}/api/payments/premium-pix`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 409) {
        Alert.alert("Aviso", "Você já possui Premium ativo.");
        return;
      }
      if (!res.ok) {
        Alert.alert("Erro", "Não foi possível gerar o PIX. Tente novamente.");
        return;
      }
      const json = await res.json() as PixData;
      setPixData(json);
      setPixModalVisible(true);
      startPollingForActivation();
    } catch {
      Alert.alert("Erro", "Não foi possível gerar o PIX. Tente novamente.");
    } finally {
      setPixLoading(false);
    }
  }

  function handleCardSuccess() {
    setCardModalVisible(false);
    showXpToast(200, "Premium ativado! ⚡");
    fetchStatus();
    Alert.alert("⚡ Premium ativado!", "Assinatura criada com sucesso! A renovação ocorre automaticamente todo mês.");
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
                await fetchStatus();
                Alert.alert("Cancelado", "Sua assinatura foi cancelada com sucesso.");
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
                <View style={[styles.activeBadge, { backgroundColor: "#10B981" }]}>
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

            {sub && (
              <View style={[styles.statusRow, { backgroundColor: `${colors.primary}10`, borderColor: `${colors.primary}20` }]}>
                <View style={[styles.statusDot, {
                  backgroundColor:
                    sub.status === "active" ? "#10B981" :
                    sub.status === "pending" ? "#F59E0B" : colors.mutedForeground,
                }]} />
                <Text style={[styles.statusText, { color: colors.mutedForeground }]}>
                  {sub.status === "active" ? "Assinatura ativa (cartão)" :
                   sub.status === "pending" ? "Aguardando pagamento" :
                   sub.status === "cancelled" ? "Cancelada" : sub.status}
                </Text>
                {sub.currentPeriodEnd && (
                  <Text style={[styles.statusDate, { color: colors.mutedForeground }]}>
                    · renova {formatDate(sub.currentPeriodEnd)}
                  </Text>
                )}
              </View>
            )}
          </View>

          {/* Preço */}
          {!isPremium && (
            <View style={[styles.priceCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.priceRow}>
                <Text style={[styles.currency, { color: colors.mutedForeground }]}>R$</Text>
                <Text style={[styles.priceAmount, { color: colors.foreground }]}>19</Text>
                <Text style={[styles.priceCents, { color: colors.foreground }]}>,90</Text>
                <Text style={[styles.pricePeriod, { color: colors.mutedForeground }]}>/mês</Text>
              </View>
              <Text style={[styles.priceNote, { color: colors.mutedForeground }]}>
                Cancele quando quiser · Sem fidelidade
              </Text>
            </View>
          )}

          {/* Benefícios */}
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
                  {isPremium && <Feather name="check-circle" size={18} color="#10B981" />}
                </View>
              </View>
            ))}
          </View>

          {/* CTAs */}
          {!isPremium ? (
            <View style={styles.ctaGroup}>
              {/* Cartão — auto-renovação */}
              <TouchableOpacity
                style={[styles.ctaCard, { backgroundColor: colors.accent }]}
                onPress={() => setCardModalVisible(true)}
              >
                <Feather name="credit-card" size={18} color="#fff" />
                <View style={styles.ctaCardText}>
                  <Text style={styles.ctaCardTitle}>Pagar com Cartão</Text>
                  <Text style={styles.ctaCardSub}>Renovação automática todo mês</Text>
                </View>
                <Feather name="chevron-right" size={18} color="#fff" />
              </TouchableOpacity>

              {/* PIX — 30 dias */}
              <TouchableOpacity
                style={[styles.ctaPix, { backgroundColor: colors.card, borderColor: colors.border }]}
                onPress={handlePixSubscribe}
                disabled={pixLoading}
              >
                {pixLoading ? (
                  <ActivityIndicator size="small" color="#10B981" />
                ) : (
                  <>
                    <Feather name="zap" size={18} color="#10B981" />
                    <View style={styles.ctaCardText}>
                      <Text style={[styles.ctaPixTitle, { color: colors.foreground }]}>Pagar com PIX</Text>
                      <Text style={[styles.ctaPixSub, { color: colors.mutedForeground }]}>30 dias · renovação manual</Text>
                    </View>
                    <Feather name="chevron-right" size={16} color={colors.mutedForeground} />
                  </>
                )}
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              style={[styles.cancelBtn, { borderColor: "#EF4444", opacity: cancelling ? 0.6 : 1 }]}
              onPress={handleCancel}
              disabled={cancelling}
            >
              {cancelling ? (
                <ActivityIndicator color="#EF4444" size="small" />
              ) : (
                <Text style={[styles.cancelBtnText, { color: "#EF4444" }]}>Cancelar assinatura</Text>
              )}
            </TouchableOpacity>
          )}

          <Text style={[styles.legal, { color: colors.mutedForeground }]}>
            Cartão: renovado automaticamente pelo Mercado Pago.{"\n"}
            PIX: válido por 30 dias — você será notificado para renovar.
          </Text>
        </ScrollView>
      )}

      {/* Modais */}
      <CardModal
        visible={cardModalVisible}
        onClose={() => setCardModalVisible(false)}
        onSuccess={handleCardSuccess}
        colors={colors}
        token={token}
        mpPublicKey={mpPublicKey}
      />
      <PixModal
        visible={pixModalVisible}
        pix={pixData}
        onClose={() => { setPixModalVisible(false); if (pollRef.current) clearInterval(pollRef.current); }}
        colors={colors}
      />
    </View>
  );
}

// ─── Estilos ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: 16, paddingBottom: 16, borderBottomWidth: 1, gap: 12,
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
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1, marginTop: 4,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontSize: 12, fontFamily: "DMSans_500Medium" },
  statusDate: { fontSize: 12, fontFamily: "DMSans_400Regular" },

  priceCard: {
    borderRadius: 16, borderWidth: 1, padding: 20, alignItems: "center", gap: 6,
  },
  priceRow: { flexDirection: "row", alignItems: "flex-end", gap: 2 },
  currency: { fontSize: 20, fontFamily: "Syne_700Bold", marginBottom: 6 },
  priceAmount: { fontSize: 48, fontFamily: "Syne_700Bold", lineHeight: 54 },
  priceCents: { fontSize: 24, fontFamily: "Syne_700Bold", marginBottom: 6 },
  pricePeriod: { fontSize: 16, fontFamily: "DMSans_400Regular", marginBottom: 8 },
  priceNote: { fontSize: 12, fontFamily: "DMSans_400Regular" },

  sectionTitle: { fontSize: 16, fontFamily: "Syne_700Bold" },
  benefitsCard: { borderRadius: 16, borderWidth: 1, overflow: "hidden" },
  benefitRow: { flexDirection: "row", alignItems: "center", padding: 14, gap: 12 },
  benefitIcon: { width: 40, height: 40, borderRadius: 10, justifyContent: "center", alignItems: "center", flexShrink: 0 },
  benefitText: { flex: 1, gap: 2 },
  benefitTitle: { fontSize: 14, fontFamily: "DMSans_600SemiBold" },
  benefitDesc: { fontSize: 12, fontFamily: "DMSans_400Regular", lineHeight: 17 },
  divider: { height: 1, marginHorizontal: 14 },

  ctaGroup: { gap: 10 },
  ctaCard: {
    flexDirection: "row", alignItems: "center", borderRadius: 16,
    paddingVertical: 16, paddingHorizontal: 18, gap: 12,
  },
  ctaCardText: { flex: 1, gap: 2 },
  ctaCardTitle: { fontSize: 15, fontFamily: "Syne_700Bold", color: "#fff" },
  ctaCardSub: { fontSize: 11, fontFamily: "DMSans_400Regular", color: "rgba(255,255,255,0.75)" },
  ctaPix: {
    flexDirection: "row", alignItems: "center", borderRadius: 16,
    borderWidth: 1, paddingVertical: 16, paddingHorizontal: 18, gap: 12,
  },
  ctaPixTitle: { fontSize: 15, fontFamily: "DMSans_600SemiBold" },
  ctaPixSub: { fontSize: 11, fontFamily: "DMSans_400Regular" },

  cancelBtn: { borderRadius: 14, borderWidth: 1, paddingVertical: 14, alignItems: "center" },
  cancelBtnText: { fontSize: 15, fontFamily: "DMSans_500Medium" },

  legal: {
    fontSize: 11, fontFamily: "DMSans_400Regular",
    textAlign: "center", lineHeight: 17,
  },
});
