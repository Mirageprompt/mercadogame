import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Modal,
  TextInput,
  Platform,
  ActivityIndicator,
  Share,
  Image,
  Animated,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/contexts/AuthContext";
import { useXpToast } from "@/contexts/XpToastContext";
import { getApiUrl } from "@/lib/api-url";
import {
  useGetNegotiationById,
  useAcceptNegotiation,
  useRejectNegotiation,
  useCancelNegotiation,
  useSendNegotiationProof,
  useConfirmNegotiation,
  useOpenDispute,
  useCreateReview,
} from "@workspace/api-client-react";
import type { Negotiation } from "@workspace/api-client-react";

// ─── Status display config ───────────────────────────────────────────────────

const STATUS_CONFIG: Record<
  string,
  { label: string; color: string; bg: string; icon: string; description: string }
> = {
  pending_acceptance: {
    label: "Aguardando vendedor",
    color: "#F59E0B",
    bg: "#F59E0B20",
    icon: "clock",
    description: "O vendedor tem 5 minutos para aceitar ou rejeitar a negociação.",
  },
  accepted: {
    label: "Em negociação",
    color: "#7C3AED",
    bg: "#7C3AED20",
    icon: "repeat",
    description: "Negociação aceita! Negocie o valor ou vá direto para o pagamento.",
  },
  pix_pending: {
    label: "PIX pendente",
    color: "#3B82F6",
    bg: "#3B82F620",
    icon: "credit-card",
    description: "Realize o pagamento via PIX para continuar.",
  },
  pix_confirmed: {
    label: "PIX confirmado",
    color: "#8B5CF6",
    bg: "#8B5CF620",
    icon: "check-circle",
    description: "Pagamento confirmado. Aguardando o vendedor enviar a prova de entrega.",
  },
  proof_sent: {
    label: "Prova enviada",
    color: "#06B6D4",
    bg: "#06B6D420",
    icon: "image",
    description: "O vendedor enviou a prova. Verifique e confirme ou abra uma disputa.",
  },
  confirmed: {
    label: "Confirmado",
    color: "#10B981",
    bg: "#10B98120",
    icon: "check-circle",
    description: "Entrega confirmada. Pagamento será liberado para o vendedor.",
  },
  completed: {
    label: "Concluído",
    color: "#10B981",
    bg: "#10B98120",
    icon: "award",
    description: "Negociação concluída com sucesso!",
  },
  cancelled: {
    label: "Cancelado",
    color: "#6B7280",
    bg: "#6B728020",
    icon: "x-circle",
    description: "Esta negociação foi cancelada.",
  },
  disputed: {
    label: "Em disputa",
    color: "#EF4444",
    bg: "#EF444420",
    icon: "alert-circle",
    description: "Uma disputa foi aberta. Nossa equipe irá analisar.",
  },
  dispute_resolved: {
    label: "Disputa encerrada",
    color: "#6B7280",
    bg: "#6B728020",
    icon: "check",
    description: "A disputa foi resolvida.",
  },
};

// ─── Timeline step ────────────────────────────────────────────────────────────

// Cada item = um step visual. O índice no array é o step index (0-6).
const FLOW_STEPS = [
  { label: "Pedido enviado" },       // 0
  { label: "Em negociação" },        // 1
  { label: "Aguardando pagamento" }, // 2
  { label: "Pagamento confirmado" }, // 3
  { label: "Aguardando prova" },     // 4  ← novo
  { label: "Prova enviada" },        // 5
  { label: "Concluído" },            // 6
];

// Retorna qual step index está ATIVO para cada status do banco
function getFlowIndex(status: string): number {
  switch (status) {
    case "pending_acceptance": return 0;
    case "accepted":           return 1;
    case "pix_pending":        return 2;
    case "pix_confirmed":      return 4; // 3=done, 4=ativo ("Aguardando prova")
    case "proof_sent":         return 5;
    case "confirmed":
    case "completed":          return 6;
    default:                   return -1;
  }
}

// ─── Sub-components ──────────────────────────────────────────────────────────

function StatusBanner({ negotiation, colors }: { negotiation: Negotiation; colors: any }) {
  const cfg = STATUS_CONFIG[negotiation.status] ?? {
    label: negotiation.status,
    color: "#6B7280",
    bg: "#6B728020",
    icon: "help-circle",
    description: "",
  };

  return (
    <View style={[styles.statusBanner, { backgroundColor: cfg.bg }]}>
      <Feather name={cfg.icon as any} size={28} color={cfg.color} />
      <Text style={[styles.statusBannerLabel, { color: cfg.color }]}>{cfg.label}</Text>
      <Text style={[styles.statusBannerDesc, { color: cfg.color + "CC" }]}>{cfg.description}</Text>
    </View>
  );
}

function Timeline({ status, colors }: { status: string; colors: any }) {
  const currentIdx = getFlowIndex(status);
  const isTerminal = ["cancelled", "disputed", "dispute_resolved"].includes(status);

  if (isTerminal) return null;

  return (
    <View style={[styles.timelineCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      {FLOW_STEPS.map((step, i) => {
        const done   = i <= currentIdx;
        const active = i === currentIdx;

        return (
          <View key={step.key} style={styles.timelineRow}>
            <View style={styles.timelineLeft}>
              <View
                style={[
                  styles.timelineDot,
                  {
                    backgroundColor: done
                      ? colors.primary
                      : active
                      ? colors.accent
                      : colors.secondary,
                    borderColor: done
                      ? colors.primary
                      : active
                      ? colors.accent
                      : colors.border,
                  },
                ]}
              >
                {done && <Feather name="check" size={10} color={colors.primaryForeground} />}
              </View>
              {i < FLOW_STEPS.length - 1 && (
                <View
                  style={[
                    styles.timelineLine,
                    { backgroundColor: done ? colors.primary : colors.border },
                  ]}
                />
              )}
            </View>
            <Text
              style={[
                styles.timelineLabel,
                {
                  color: done ? colors.foreground : colors.mutedForeground,
                  fontFamily: active ? "DMSans_600SemiBold" : "DMSans_400Regular",
                },
              ]}
            >
              {step.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function AmountCard({ negotiation, colors }: { negotiation: Negotiation; colors: any }) {
  return (
    <View style={[styles.amountCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Resumo financeiro</Text>
      <View style={styles.amountRow}>
        <Text style={[styles.amountLabel, { color: colors.mutedForeground }]}>Valor total</Text>
        <Text style={[styles.amountValue, { color: colors.foreground }]}>
          R$ {Number(negotiation.amount).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
        </Text>
      </View>
      <View style={styles.amountRow}>
        <Text style={[styles.amountLabel, { color: colors.mutedForeground }]}>
          Taxa plataforma ({negotiation.platformFeePct}%)
        </Text>
        <Text style={[styles.amountValue, { color: colors.mutedForeground }]}>
          – R$ {Number(negotiation.platformFeeAmount).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
        </Text>
      </View>
      <View style={[styles.amountDivider, { backgroundColor: colors.border }]} />
      <View style={styles.amountRow}>
        <Text style={[styles.amountLabel, { color: colors.foreground, fontFamily: "DMSans_600SemiBold" }]}>
          Valor líquido (vendedor)
        </Text>
        <Text style={[styles.amountTotal, { color: colors.primary }]}>
          R$ {Number(negotiation.netAmount).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
        </Text>
      </View>
    </View>
  );
}

// ─── Proof section ────────────────────────────────────────────────────────────

function ProofSentSection({
  negotiation,
  colors,
  onConfirm,
  onDispute,
}: {
  negotiation: Negotiation;
  colors: any;
  onConfirm: () => void;
  onDispute: () => void;
}) {
  return (
    <View style={[styles.proofCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.pixHeader}>
        <Feather name="image" size={20} color={colors.accent} />
        <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Prova de entrega</Text>
      </View>

      {negotiation.proofScreenshotUrl ? (
        <Image
          source={{ uri: negotiation.proofScreenshotUrl }}
          style={[styles.proofImage, { borderColor: colors.border }]}
          resizeMode="cover"
        />
      ) : (
        <View style={[styles.pixNoCode, { backgroundColor: colors.secondary }]}>
          <Feather name="image" size={16} color={colors.mutedForeground} />
          <Text style={[styles.pixHint, { color: colors.mutedForeground, flex: 1 }]}>
            Nenhuma imagem de prova foi anexada.
          </Text>
        </View>
      )}

      {negotiation.proofSentAt && (
        <Text style={[styles.pixExpiry, { color: colors.mutedForeground }]}>
          Enviado em: {new Date(negotiation.proofSentAt).toLocaleString("pt-BR")}
        </Text>
      )}

      <View style={styles.proofActions}>
        <TouchableOpacity
          style={[styles.proofBtn, { backgroundColor: colors.primary, flex: 1 }]}
          onPress={onConfirm}
        >
          <Feather name="check" size={16} color={colors.primaryForeground} />
          <Text style={[styles.proofBtnText, { color: colors.primaryForeground }]}>Confirmar recebimento</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.proofBtn, { backgroundColor: "#EF444420", borderColor: "#EF4444", borderWidth: 1 }]}
          onPress={onDispute}
        >
          <Feather name="alert-circle" size={16} color="#EF4444" />
          <Text style={[styles.proofBtnText, { color: "#EF4444" }]}>Disputar</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ─── Dispute modal ────────────────────────────────────────────────────────────

function DisputeModal({
  visible,
  onClose,
  onSubmit,
  colors,
}: {
  visible: boolean;
  onClose: () => void;
  onSubmit: (reason: string) => void;
  colors: any;
}) {
  const [reason, setReason] = useState("");

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalSheet, { backgroundColor: colors.card }]}>
          <View style={styles.modalHandle} />
          <Text style={[styles.modalTitle, { color: colors.foreground }]}>Abrir disputa</Text>
          <Text style={[styles.modalSubtitle, { color: colors.mutedForeground }]}>
            Descreva o problema para que nossa equipe possa analisar.
          </Text>

          <View style={[styles.reasonInput, { backgroundColor: colors.background, borderColor: colors.border }]}>
            <TextInput
              style={[styles.reasonText, { color: colors.foreground }]}
              placeholder="Ex: O item entregue é diferente do anunciado..."
              placeholderTextColor={colors.mutedForeground}
              value={reason}
              onChangeText={setReason}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
          </View>

          <View style={styles.modalActions}>
            <TouchableOpacity
              style={[styles.modalCancelBtn, { borderColor: colors.border, backgroundColor: colors.secondary }]}
              onPress={onClose}
            >
              <Text style={[styles.modalCancelText, { color: colors.foreground }]}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modalSubmitBtn, { backgroundColor: "#EF4444", opacity: reason.trim().length < 10 ? 0.5 : 1 }]}
              onPress={() => reason.trim().length >= 10 && onSubmit(reason.trim())}
            >
              <Text style={styles.modalSubmitText}>Abrir disputa</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ─── Proof upload modal (for seller) ─────────────────────────────────────────

function ProofUploadModal({
  visible,
  onClose,
  onSubmit,
  colors,
  loading,
}: {
  visible: boolean;
  onClose: () => void;
  onSubmit: (photoUri: string) => void;
  colors: any;
  loading: boolean;
}) {
  const [photoUri, setPhotoUri] = useState<string | null>(null);

  async function pickPhoto() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: "images",
      allowsEditing: true,
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) setPhotoUri(result.assets[0].uri);
  }

  async function takePhoto() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Permissão necessária", "Precisamos da câmera.");
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ allowsEditing: true, quality: 0.8 });
    if (!result.canceled && result.assets[0]) setPhotoUri(result.assets[0].uri);
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalSheet, { backgroundColor: colors.card }]}>
          <View style={styles.modalHandle} />
          <Text style={[styles.modalTitle, { color: colors.foreground }]}>Enviar prova de entrega</Text>
          <Text style={[styles.modalSubtitle, { color: colors.mutedForeground }]}>
            Tire uma foto ou escolha uma imagem que comprove a entrega do item.
          </Text>

          {photoUri ? (
            <View style={styles.proofPreviewContainer}>
              <Image
                source={{ uri: photoUri }}
                style={[styles.proofPreview, { borderColor: colors.primary }]}
                resizeMode="cover"
              />
              <TouchableOpacity
                style={[styles.changeBtn, { borderColor: colors.border }]}
                onPress={pickPhoto}
              >
                <Text style={[styles.changeBtnText, { color: colors.foreground }]}>Trocar foto</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.photoOptions}>
              <TouchableOpacity
                style={[styles.photoOptionBtn, { backgroundColor: colors.secondary, borderColor: colors.border }]}
                onPress={takePhoto}
              >
                <Feather name="camera" size={24} color={colors.primary} />
                <Text style={[styles.photoOptionText, { color: colors.foreground }]}>Câmera</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.photoOptionBtn, { backgroundColor: colors.secondary, borderColor: colors.border }]}
                onPress={pickPhoto}
              >
                <Feather name="image" size={24} color={colors.accent} />
                <Text style={[styles.photoOptionText, { color: colors.foreground }]}>Galeria</Text>
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.modalActions}>
            <TouchableOpacity
              style={[styles.modalCancelBtn, { borderColor: colors.border, backgroundColor: colors.secondary }]}
              onPress={onClose}
              disabled={loading}
            >
              <Text style={[styles.modalCancelText, { color: colors.foreground }]}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.modalSubmitBtn,
                { backgroundColor: colors.primary, opacity: (!photoUri || loading) ? 0.5 : 1 },
              ]}
              onPress={() => photoUri && onSubmit(photoUri)}
              disabled={!photoUri || loading}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.modalSubmitText}>Enviar prova</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ─── Helpers de cartão ────────────────────────────────────────────────────────

/** BINs das principais bandeiras BR (6 primeiros dígitos) */
function detectCardBrand(num: string): { brand: string; mpId: string; cvvLen: number } {
  const n = num.replace(/\D/g, "");
  if (/^4/.test(n)) return { brand: "Visa", mpId: "visa", cvvLen: 3 };
  if (/^5[1-5]/.test(n) || /^2[2-7]/.test(n)) return { brand: "Mastercard", mpId: "master", cvvLen: 3 };
  if (/^3[47]/.test(n)) return { brand: "Amex", mpId: "amex", cvvLen: 4 };
  if (/^6011|^65|^622/.test(n)) return { brand: "Discover", mpId: "discover", cvvLen: 3 };
  if (/^506(7[67]|699|77[3-8])|^509[0-1]/.test(n)) return { brand: "Elo", mpId: "elo", cvvLen: 3 };
  if (/^636368|^636369|^438935|^504175|^451416|^636120/.test(n)) return { brand: "Elo", mpId: "elo", cvvLen: 3 };
  if (/^384100|^384140|^384160|^606282|^637095|^637568|^637599|^637609|^637612/.test(n)) return { brand: "Hipercard", mpId: "hipercard", cvvLen: 3 };
  return { brand: "Cartão", mpId: "visa", cvvLen: 3 };
}

function formatCardNumber(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 16);
  return digits.replace(/(.{4})/g, "$1 ").trim();
}

function formatExpiry(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

/** Tokeniza cartão direto na API do MP usando a public key */
async function tokenizeCard(params: {
  mpPublicKey: string;
  cardNumber: string;
  expirationMonth: number;
  expirationYear: number;
  cvv: string;
  holderName: string;
  holderCpf: string;
}): Promise<string> {
  const res = await fetch(
    `https://api.mercadopago.com/v1/card_tokens?public_key=${encodeURIComponent(params.mpPublicKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        card_number: params.cardNumber.replace(/\s/g, ""),
        expiration_month: params.expirationMonth,
        expiration_year: params.expirationYear,
        security_code: params.cvv,
        cardholder: {
          name: String(params.holderName).toUpperCase().trim(),
          identification: {
            type: "CPF",
            number: params.holderCpf.replace(/\D/g, "").slice(0, 11),
          },
        },
      }),
    },
  );
  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as Record<string, unknown>;
    throw new Error(String((body as any)?.message ?? "Erro ao tokenizar cartão"));
  }
  const data = await res.json() as Record<string, unknown>;
  if (!data["id"]) throw new Error("Token inválido retornado pelo MP");
  return String(data["id"]);
}

// ─── Modal de pagamento com cartão ───────────────────────────────────────────

function CardPaymentModal({
  visible,
  negotiationId,
  amount,
  onClose,
  onSuccess,
  colors,
  token,
}: {
  visible: boolean;
  negotiationId: string;
  amount: number;
  onClose: () => void;
  onSuccess: () => void;
  colors: any;
  token: string;
}) {
  const [cardNumber, setCardNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvv, setCvv] = useState("");
  const [holderName, setHolderName] = useState("");
  const [holderCpf, setHolderCpf] = useState("");
  const [installments, setInstallments] = useState(1);
  const [loading, setLoading] = useState(false);
  const [mpPublicKey, setMpPublicKey] = useState<string | null>(null);

  const cardInfo = detectCardBrand(cardNumber);

  // Buscar public key ao abrir
  React.useEffect(() => {
    if (!visible) return;
    fetch(`${getApiUrl()}/api/payments/config`)
      .then(r => r.ok ? r.json() : Promise.reject())
      .then((d: any) => setMpPublicKey(d.mpPublicKey))
      .catch(() => {
        Alert.alert("Erro", "Não foi possível carregar configuração de pagamento.");
        onClose();
      });
  }, [visible]);

  function handleClose() {
    if (loading) return;
    setCardNumber(""); setExpiry(""); setCvv(""); setHolderName(""); setHolderCpf(""); setInstallments(1);
    onClose();
  }

  async function handlePay() {
    if (!mpPublicKey) { Alert.alert("Erro", "Configuração de pagamento indisponível."); return; }

    const digits = cardNumber.replace(/\s/g, "");
    if (digits.length < 13) { Alert.alert("Cartão inválido", "Número de cartão incompleto."); return; }
    const expiryParts = expiry.split("/");
    const expMonth = Number(expiryParts[0]);
    const expYear = Number(`20${expiryParts[1]}`);
    if (!expMonth || !expYear || expMonth < 1 || expMonth > 12) { Alert.alert("Validade inválida", "Use o formato MM/AA."); return; }
    if (cvv.length < 3) { Alert.alert("CVV inválido", "Código de segurança incompleto."); return; }
    if (holderName.trim().split(" ").length < 2) { Alert.alert("Nome inválido", "Digite nome e sobrenome como no cartão."); return; }
    if (holderCpf.replace(/\D/g, "").length !== 11) { Alert.alert("CPF inválido", "Digite o CPF completo (11 dígitos)."); return; }

    setLoading(true);
    try {
      // 1. Tokenizar o cartão no MP (dados não tocam nosso servidor)
      const cardToken = await tokenizeCard({
        mpPublicKey,
        cardNumber,
        expirationMonth: expMonth,
        expirationYear: expYear,
        cvv,
        holderName,
        holderCpf,
      });

      // 2. Enviar token pro nosso backend
      const res = await fetch(`${getApiUrl()}/api/payments/card`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          negotiationId,
          token: cardToken,
          installments,
          paymentMethodId: cardInfo.mpId,
        }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({})) as Record<string, unknown>;
        const msg = String((body as any)?.message ?? "Pagamento recusado. Verifique os dados ou tente outro cartão.");
        Alert.alert("Pagamento recusado", msg);
        return;
      }

      const data = await res.json() as Record<string, unknown>;
      const status = String(data["status"] ?? "");

      if (status === "approved") {
        Alert.alert("✅ Pagamento aprovado!", "Seu pagamento foi confirmado. O vendedor foi notificado.");
        handleClose();
        onSuccess();
      } else if (status === "in_process") {
        Alert.alert("⏳ Em análise", "Seu pagamento está sendo analisado. Você será notificado em breve.");
        handleClose();
        onSuccess();
      } else {
        Alert.alert("Pagamento recusado", "Não foi possível processar o pagamento. Tente novamente ou use outro cartão.");
      }
    } catch {
      Alert.alert("Erro", "Falha ao processar pagamento. Verifique sua conexão e tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  const isReady = cardNumber.replace(/\s/g, "").length >= 13 &&
    expiry.length === 5 && cvv.length >= 3 &&
    holderName.trim().split(" ").length >= 2 &&
    holderCpf.replace(/\D/g, "").length === 11;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <View style={styles.modalOverlay}>
        <ScrollView
          style={{ width: "100%" }}
          contentContainerStyle={{ justifyContent: "flex-end", minHeight: "100%" }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={[styles.modalSheet, { backgroundColor: colors.card, paddingBottom: 40 }]}>
            <View style={styles.modalHandle} />

            {/* Header */}
            <View style={[styles.pixHeader, { justifyContent: "space-between" }]}>
              <View style={styles.pixHeader}>
                <Feather name="credit-card" size={20} color={colors.primary} />
                <Text style={[styles.modalTitle, { color: colors.foreground }]}>Cartão de crédito</Text>
              </View>
              <TouchableOpacity onPress={handleClose} disabled={loading}>
                <Feather name="x" size={20} color={colors.mutedForeground} />
              </TouchableOpacity>
            </View>

            {/* Valor */}
            <View style={[styles.pixInfoBox, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
              <Feather name="dollar-sign" size={14} color={colors.mutedForeground} />
              <Text style={[styles.pixHint, { color: colors.foreground, flex: 1 }]}>
                Total:{" "}
                <Text style={{ fontFamily: "Syne_700Bold", color: colors.primary }}>
                  R$ {amount.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                </Text>
              </Text>
              {cardInfo.brand !== "Cartão" && (
                <Text style={[styles.pixHint, { color: colors.primary, fontFamily: "DMSans_600SemiBold" }]}>
                  {cardInfo.brand}
                </Text>
              )}
            </View>

            {/* Número do cartão */}
            <View>
              <Text style={[styles.cardLabel, { color: colors.mutedForeground }]}>Número do cartão</Text>
              <View style={[styles.cardInput, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
                <Feather name="credit-card" size={16} color={colors.mutedForeground} />
                <TextInput
                  style={[styles.cardInputText, { color: colors.foreground }]}
                  placeholder="0000 0000 0000 0000"
                  placeholderTextColor={colors.mutedForeground}
                  value={cardNumber}
                  onChangeText={v => setCardNumber(formatCardNumber(v))}
                  keyboardType="number-pad"
                  maxLength={19}
                />
              </View>
            </View>

            {/* Validade + CVV */}
            <View style={styles.cardRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardLabel, { color: colors.mutedForeground }]}>Validade</Text>
                <View style={[styles.cardInput, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
                  <TextInput
                    style={[styles.cardInputText, { color: colors.foreground }]}
                    placeholder="MM/AA"
                    placeholderTextColor={colors.mutedForeground}
                    value={expiry}
                    onChangeText={v => setExpiry(formatExpiry(v))}
                    keyboardType="number-pad"
                    maxLength={5}
                  />
                </View>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardLabel, { color: colors.mutedForeground }]}>CVV</Text>
                <View style={[styles.cardInput, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
                  <TextInput
                    style={[styles.cardInputText, { color: colors.foreground }]}
                    placeholder={"•".repeat(cardInfo.cvvLen)}
                    placeholderTextColor={colors.mutedForeground}
                    value={cvv}
                    onChangeText={v => setCvv(v.replace(/\D/g, "").slice(0, cardInfo.cvvLen))}
                    keyboardType="number-pad"
                    maxLength={cardInfo.cvvLen}
                    secureTextEntry
                  />
                </View>
              </View>
            </View>

            {/* Nome no cartão */}
            <View>
              <Text style={[styles.cardLabel, { color: colors.mutedForeground }]}>Nome (como no cartão)</Text>
              <View style={[styles.cardInput, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
                <TextInput
                  style={[styles.cardInputText, { color: colors.foreground }]}
                  placeholder="NOME SOBRENOME"
                  placeholderTextColor={colors.mutedForeground}
                  value={holderName}
                  onChangeText={v => setHolderName(v.toUpperCase().slice(0, 60))}
                  autoCapitalize="characters"
                  maxLength={60}
                />
              </View>
            </View>

            {/* CPF do titular */}
            <View>
              <Text style={[styles.cardLabel, { color: colors.mutedForeground }]}>CPF do titular</Text>
              <View style={[styles.cardInput, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
                <TextInput
                  style={[styles.cardInputText, { color: colors.foreground }]}
                  placeholder="000.000.000-00"
                  placeholderTextColor={colors.mutedForeground}
                  value={holderCpf}
                  onChangeText={v => setHolderCpf(v.replace(/\D/g, "").slice(0, 11))}
                  keyboardType="number-pad"
                  maxLength={11}
                />
              </View>
            </View>

            {/* Parcelas */}
            <View>
              <Text style={[styles.cardLabel, { color: colors.mutedForeground }]}>Parcelas</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 4 }}>
                <View style={styles.installmentsRow}>
                  {[1, 2, 3, 6, 12].map(n => (
                    <TouchableOpacity
                      key={n}
                      style={[
                        styles.installmentChip,
                        {
                          backgroundColor: installments === n ? colors.primary : colors.secondary,
                          borderColor: installments === n ? colors.primary : colors.border,
                        },
                      ]}
                      onPress={() => setInstallments(n)}
                    >
                      <Text style={[
                        styles.installmentChipText,
                        { color: installments === n ? colors.primaryForeground : colors.foreground },
                      ]}>
                        {n === 1 ? "1x (sem juros)" : `${n}x de R$ ${(amount / n).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>
            </View>

            {/* Segurança */}
            <View style={[styles.pixInfoBox, { backgroundColor: "#10B98115", borderColor: "#10B98140" }]}>
              <Feather name="shield" size={14} color="#10B981" />
              <Text style={[styles.pixHint, { color: "#10B981", flex: 1 }]}>
                Seus dados são tokenizados pelo Mercado Pago e não tocam nossos servidores.
              </Text>
            </View>

            {/* Botão pagar */}
            <TouchableOpacity
              style={[styles.paymentOptionBtn, {
                backgroundColor: colors.primary,
                opacity: (!isReady || loading) ? 0.5 : 1,
                justifyContent: "center",
              }]}
              onPress={handlePay}
              disabled={!isReady || loading}
            >
              {loading ? (
                <ActivityIndicator size="small" color={colors.primaryForeground} />
              ) : (
                <Text style={[styles.paymentOptionTitle, { color: colors.primaryForeground, textAlign: "center" }]}>
                  Pagar R$ {amount.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

// ─── Payment choice section (buyer, status=accepted) ─────────────────────────

function PaymentChoiceSection({
  colors,
  loading,
  onPixChosen,
  onCardChosen,
}: {
  colors: any;
  loading: boolean;
  onPixChosen: () => void;
  onCardChosen: () => void;
}) {
  return (
    <View style={[styles.pixCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.pixHeader}>
        <Feather name="credit-card" size={20} color={colors.primary} />
        <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Como deseja pagar?</Text>
      </View>
      <Text style={[styles.pixHint, { color: colors.mutedForeground }]}>
        Escolha o método de pagamento. O valor ficará retido em escrow até a entrega ser confirmada.
      </Text>

      {/* PIX option */}
      <TouchableOpacity
        style={[styles.paymentOptionBtn, { backgroundColor: colors.primary, opacity: loading ? 0.7 : 1 }]}
        onPress={onPixChosen}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator size="small" color={colors.primaryForeground} />
        ) : (
          <>
            <Feather name="zap" size={20} color={colors.primaryForeground} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.paymentOptionTitle, { color: colors.primaryForeground }]}>
                PIX — Pagamento imediato
              </Text>
              <Text style={[styles.paymentOptionSub, { color: colors.primaryForeground + "CC" }]}>
                Aprovação automática em segundos
              </Text>
            </View>
            <Feather name="chevron-right" size={18} color={colors.primaryForeground} />
          </>
        )}
      </TouchableOpacity>

      {/* Card option */}
      <TouchableOpacity
        style={[styles.paymentOptionBtn, {
          backgroundColor: colors.secondary,
          borderColor: colors.border,
          borderWidth: 1,
        }]}
        onPress={onCardChosen}
        disabled={loading}
      >
        <Feather name="credit-card" size={20} color={colors.foreground} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.paymentOptionTitle, { color: colors.foreground }]}>
            Cartão de crédito
          </Text>
          <Text style={[styles.paymentOptionSub, { color: colors.mutedForeground }]}>
            Visa, Mastercard, Elo, Amex
          </Text>
        </View>
        <Feather name="chevron-right" size={18} color={colors.mutedForeground} />
      </TouchableOpacity>
    </View>
  );
}

// ─── Initiated PIX display (no "já paguei" button — webhook handles it) ───────

function InitiatedPixSection({
  copyPaste,
  qrCodeBase64,
  expiresAt,
  colors,
}: {
  copyPaste: string;
  qrCodeBase64: string | null;
  expiresAt: string | null;
  colors: any;
}) {
  async function handleCopy() {
    if (!copyPaste) return;
    try {
      await Share.share({ message: copyPaste });
    } catch {
      // dismissed
    }
  }

  return (
    <View style={[styles.pixCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.pixHeader}>
        <Feather name="zap" size={20} color={colors.primary} />
        <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Pagamento PIX gerado</Text>
      </View>

      <View style={[styles.pixInfoBox, { backgroundColor: "#10B98115", borderColor: "#10B98140" }]}>
        <Feather name="info" size={14} color="#10B981" />
        <Text style={[styles.pixHint, { color: "#10B981", flex: 1 }]}>
          Pague o PIX pelo app do seu banco. A confirmação é automática.
        </Text>
      </View>

      {qrCodeBase64 && (
        <View style={styles.qrContainer}>
          <Image
            source={{ uri: `data:image/png;base64,${qrCodeBase64}` }}
            style={styles.qrImage}
            resizeMode="contain"
          />
          <Text style={[styles.qrHint, { color: colors.mutedForeground }]}>
            Escaneie com o app do seu banco
          </Text>
        </View>
      )}

      <Text style={[styles.pixHint, { color: colors.mutedForeground }]}>
        Ou use o código copia e cola:
      </Text>
      <View style={[styles.pixCodeBox, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
        <Text style={[styles.pixCode, { color: colors.foreground }]} numberOfLines={3} selectable>
          {copyPaste}
        </Text>
      </View>
      <TouchableOpacity
        style={[styles.copyBtn, { backgroundColor: colors.primary }]}
        onPress={handleCopy}
      >
        <Feather name="share-2" size={16} color={colors.primaryForeground} />
        <Text style={[styles.copyBtnText, { color: colors.primaryForeground }]}>
          Compartilhar / Copiar código PIX
        </Text>
      </TouchableOpacity>

      {expiresAt && (
        <Text style={[styles.pixExpiry, { color: colors.accent }]}>
          ⏱ Expira em: {new Date(expiresAt).toLocaleString("pt-BR")}
        </Text>
      )}
    </View>
  );
}

// ─── Verification code + recording guide (seller, status=pix_confirmed) ───────

const RECORDING_STEPS = [
  {
    icon: "play-circle" as const,
    title: "1. Ative a gravação de tela",
    desc: 'Deslize o painel de controle e toque em "Gravação de Tela" (ou use o atalho do sistema).',
  },
  {
    icon: "monitor" as const,
    title: "2. Abra o jogo",
    desc: "Entre no jogo onde o item será entregue. A gravação deve estar ativa.",
  },
  {
    icon: "type" as const,
    title: "3. Digite o código no chat do jogo",
    desc: "No chat do jogo, escreva o código de verificação exibido abaixo para o comprador ver.",
  },
  {
    icon: "package" as const,
    title: "4. Entregue o item",
    desc: "Realize a entrega do item para o comprador enquanto a gravação captura tudo.",
  },
  {
    icon: "stop-circle" as const,
    title: "5. Pare a gravação e envie",
    desc: "Encerre a gravação, volte aqui e envie o vídeo tocando no botão abaixo.",
  },
];

function VerificationCodeSection({
  verificationCode,
  ocrStatus,
  colors,
  onUploadVideo,
}: {
  verificationCode: string | null;
  ocrStatus: "idle" | "processing" | "approved" | "failed";
  colors: any;
  onUploadVideo: () => void;
}) {
  async function handleCopyCode() {
    if (!verificationCode) return;
    try {
      await Share.share({ message: `Código de verificação MercadoGame: ${verificationCode}` });
    } catch {
      // dismissed
    }
  }

  return (
    <View style={[styles.pixCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      {/* Header */}
      <View style={styles.pixHeader}>
        <Feather name="shield" size={20} color="#8B5CF6" />
        <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
          Código de verificação
        </Text>
      </View>

      {/* Code display */}
      {verificationCode ? (
        <>
          <View style={[styles.codeBox, { backgroundColor: "#8B5CF615", borderColor: "#8B5CF660" }]}>
            <Text style={styles.codeText}>{verificationCode}</Text>
            <Text style={[styles.codeHint, { color: "#8B5CF6" }]}>
              Este código prova que você é o vendedor legítimo
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.copyBtn, { backgroundColor: "#8B5CF6" }]}
            onPress={handleCopyCode}
          >
            <Feather name="copy" size={16} color="#fff" />
            <Text style={[styles.copyBtnText, { color: "#fff" }]}>Copiar código</Text>
          </TouchableOpacity>
        </>
      ) : (
        <View style={[styles.pixNoCode, { backgroundColor: colors.secondary }]}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={[styles.pixHint, { color: colors.mutedForeground, flex: 1 }]}>
            Código sendo gerado…
          </Text>
        </View>
      )}

      {/* Divider */}
      <View style={[styles.amountDivider, { backgroundColor: colors.border }]} />

      {/* Recording guide */}
      <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
        📹 Guia de gravação
      </Text>
      <Text style={[styles.pixHint, { color: colors.mutedForeground }]}>
        Grave a tela enquanto entrega o item para liberar o pagamento automaticamente.
      </Text>

      {RECORDING_STEPS.map((step) => (
        <View key={step.title} style={styles.guideStep}>
          <View style={[styles.guideIcon, { backgroundColor: colors.secondary }]}>
            <Feather name={step.icon} size={16} color={colors.primary} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.guideStepTitle, { color: colors.foreground }]}>{step.title}</Text>
            <Text style={[styles.guideStepDesc, { color: colors.mutedForeground }]}>{step.desc}</Text>
          </View>
        </View>
      ))}

      {/* OCR status feedback */}
      {ocrStatus === "processing" && (
        <View style={[styles.ocrStatus, { backgroundColor: "#F59E0B15", borderColor: "#F59E0B40" }]}>
          <ActivityIndicator size="small" color="#F59E0B" />
          <Text style={[styles.pixHint, { color: "#F59E0B", flex: 1 }]}>
            Validando vídeo… Aguarde a confirmação.
          </Text>
        </View>
      )}
      {ocrStatus === "approved" && (
        <View style={[styles.ocrStatus, { backgroundColor: "#10B98115", borderColor: "#10B98140" }]}>
          <Feather name="check-circle" size={16} color="#10B981" />
          <Text style={[styles.pixHint, { color: "#10B981", flex: 1 }]}>
            Código validado! Pagamento liberado.
          </Text>
        </View>
      )}
      {ocrStatus === "failed" && (
        <View style={[styles.ocrStatus, { backgroundColor: "#EF444415", borderColor: "#EF444440" }]}>
          <Feather name="alert-circle" size={16} color="#EF4444" />
          <Text style={[styles.pixHint, { color: "#EF4444", flex: 1 }]}>
            Código não encontrado. Grave novamente mostrando o código claramente.
          </Text>
        </View>
      )}

      {/* Upload button */}
      {ocrStatus !== "approved" && (
        <TouchableOpacity
          style={[styles.uploadVideoBtn, { backgroundColor: colors.primary }]}
          onPress={onUploadVideo}
        >
          <Feather name="upload" size={18} color={colors.primaryForeground} />
          <Text style={[styles.copyBtnText, { color: colors.primaryForeground }]}>
            {ocrStatus === "failed" ? "Enviar novo vídeo" : "Enviar vídeo de entrega"}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

// ─── Video upload modal ───────────────────────────────────────────────────────

function VideoUploadModal({
  visible,
  onClose,
  onSubmit,
  colors,
  loading,
}: {
  visible: boolean;
  onClose: () => void;
  onSubmit: (videoUri: string) => void;
  colors: any;
  loading: boolean;
}) {
  const [videoUri, setVideoUri] = useState<string | null>(null);
  const [videoName, setVideoName] = useState<string>("");

  async function pickVideo() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Permissão necessária", "Permita o acesso à galeria nas configurações do dispositivo.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: "videos",
      allowsEditing: false,
      quality: 1,
    });
    if (!result.canceled && result.assets[0]) {
      setVideoUri(result.assets[0].uri);
      const parts = result.assets[0].uri.split("/");
      setVideoName(parts[parts.length - 1] ?? "video.mp4");
    }
  }

  function handleClose() {
    if (loading) return;
    setVideoUri(null);
    setVideoName("");
    onClose();
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalSheet, { backgroundColor: colors.card }]}>
          <View style={styles.modalHandle} />
          <Text style={[styles.modalTitle, { color: colors.foreground }]}>Enviar vídeo de entrega</Text>
          <Text style={[styles.modalSubtitle, { color: colors.mutedForeground }]}>
            Selecione o vídeo da galeria onde o código de verificação aparece durante a entrega.
          </Text>

          {videoUri ? (
            <View style={[styles.videoSelectedBox, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
              <Feather name="video" size={24} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.guideStepTitle, { color: colors.foreground }]} numberOfLines={1}>
                  {videoName}
                </Text>
                <Text style={[styles.pixHint, { color: colors.mutedForeground }]}>
                  Vídeo selecionado ✓
                </Text>
              </View>
              <TouchableOpacity onPress={pickVideo} disabled={loading}>
                <Text style={[styles.changeBtnText, { color: colors.primary }]}>Trocar</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              style={[styles.videoPickBtn, { backgroundColor: colors.secondary, borderColor: colors.border }]}
              onPress={pickVideo}
            >
              <Feather name="video" size={28} color={colors.primary} />
              <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
                Escolher vídeo da galeria
              </Text>
              <Text style={[styles.pixHint, { color: colors.mutedForeground }]}>
                Toque para selecionar
              </Text>
            </TouchableOpacity>
          )}

          <View style={[styles.pixInfoBox, { backgroundColor: "#F59E0B15", borderColor: "#F59E0B40" }]}>
            <Feather name="info" size={14} color="#F59E0B" />
            <Text style={[styles.pixHint, { color: "#F59E0B", flex: 1 }]}>
              O vídeo deve mostrar o código {"\""}<Text style={{ fontFamily: "DMSans_700Bold" }}>MG-XXXX-XXXX{"\""}</Text> digitado no chat do jogo.
            </Text>
          </View>

          <View style={styles.modalActions}>
            <TouchableOpacity
              style={[styles.modalCancelBtn, { borderColor: colors.border, backgroundColor: colors.secondary }]}
              onPress={handleClose}
              disabled={loading}
            >
              <Text style={[styles.modalCancelText, { color: colors.foreground }]}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.modalSubmitBtn,
                { backgroundColor: colors.primary, opacity: (!videoUri || loading) ? 0.5 : 1 },
              ]}
              onPress={() => videoUri && onSubmit(videoUri)}
              disabled={!videoUri || loading}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.modalSubmitText}>Enviar vídeo</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ─── Counter-Offer Modal (vendedor escolhe o desconto) ────────────────────────

const PRESET_PCTS = [5, 10, 15, 20];

function CounterOfferModal({
  visible,
  onClose,
  onSubmit,
  originalAmount,
  colors,
  loading,
}: {
  visible: boolean;
  onClose: () => void;
  onSubmit: (pct: number) => void;
  originalAmount: number;
  colors: any;
  loading: boolean;
}) {
  const [selectedPct, setSelectedPct] = useState<number | null>(null);
  const [customPct, setCustomPct] = useState("");

  const effectivePct = selectedPct ?? (customPct !== "" ? Number(customPct) : 0);
  const discountValue = (originalAmount * effectivePct) / 100;
  const finalAmount = originalAmount - discountValue;
  const isValid = effectivePct >= 1 && effectivePct <= 30;

  function handleClose() {
    if (loading) return;
    setSelectedPct(null);
    setCustomPct("");
    onClose();
  }

  function handlePreset(pct: number) {
    setSelectedPct(pct);
    setCustomPct("");
  }

  function handleCustomChange(v: string) {
    const clean = v.replace(/\D/g, "").slice(0, 2);
    setCustomPct(clean);
    setSelectedPct(null);
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalSheet, { backgroundColor: colors.card, paddingBottom: 36 }]}>
          <View style={styles.modalHandle} />

          {/* Header gamificado */}
          <LinearGradient
            colors={["#5B21B6", "#7C3AED"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={coStyles.counterHeader}
          >
            <Text style={coStyles.counterHeaderEmoji}>⚡</Text>
            <View style={{ flex: 1 }}>
              <Text style={coStyles.counterHeaderTitle}>Fazer contra-proposta</Text>
              <Text style={coStyles.counterHeaderSub}>Ofereça um desconto e feche negócio!</Text>
            </View>
          </LinearGradient>

          {/* Preço original */}
          <View style={coStyles.priceRow}>
            <View style={{ flex: 1 }}>
              <Text style={[coStyles.priceLabel, { color: colors.mutedForeground }]}>Preço original</Text>
              <Text style={[coStyles.priceOrig, { color: colors.mutedForeground }]}>
                R$ {originalAmount.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
              </Text>
            </View>
            {isValid && (
              <View style={coStyles.savingsTag}>
                <Text style={coStyles.savingsText}>
                  -{effectivePct}% = R$ {discountValue.toLocaleString("pt-BR", { minimumFractionDigits: 2 })} off
                </Text>
              </View>
            )}
          </View>

          {/* Preço final grande */}
          <View style={[coStyles.finalCard, { backgroundColor: isValid ? "#7C3AED15" : colors.secondary, borderColor: isValid ? "#7C3AED50" : colors.border }]}>
            <Text style={[coStyles.finalLabel, { color: colors.mutedForeground }]}>Novo preço para o comprador</Text>
            <Text style={[coStyles.finalPrice, { color: isValid ? "#7C3AED" : colors.mutedForeground }]}>
              {isValid
                ? `R$ ${finalAmount.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`
                : "— Selecione um desconto —"}
            </Text>
          </View>

          {/* Chips de desconto preset */}
          <Text style={[coStyles.sectionLabel, { color: colors.foreground }]}>
            🎮 Descontos rápidos
          </Text>
          <View style={coStyles.chipsRow}>
            {PRESET_PCTS.map((pct) => {
              const isSelected = selectedPct === pct;
              return (
                <TouchableOpacity
                  key={pct}
                  style={[
                    coStyles.chip,
                    {
                      backgroundColor: isSelected ? "#7C3AED" : colors.secondary,
                      borderColor: isSelected ? "#7C3AED" : colors.border,
                    },
                  ]}
                  onPress={() => handlePreset(pct)}
                >
                  <Text style={[coStyles.chipPct, { color: isSelected ? "#fff" : colors.foreground }]}>
                    -{pct}%
                  </Text>
                  <Text style={[coStyles.chipAmount, { color: isSelected ? "#ffffffCC" : colors.mutedForeground }]}>
                    R$ {((originalAmount * (100 - pct)) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 0 })}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Desconto customizado */}
          <Text style={[coStyles.sectionLabel, { color: colors.foreground }]}>
            ✍️ Ou informe o % (máx. 30%)
          </Text>
          <View style={[coStyles.customInput, { backgroundColor: colors.secondary, borderColor: selectedPct === null && customPct ? "#7C3AED" : colors.border }]}>
            <TextInput
              style={[coStyles.customInputText, { color: colors.foreground }]}
              placeholder="Ex: 25"
              placeholderTextColor={colors.mutedForeground}
              value={customPct}
              onChangeText={handleCustomChange}
              keyboardType="number-pad"
              maxLength={2}
            />
            <Text style={[coStyles.customSuffix, { color: colors.mutedForeground }]}>%</Text>
          </View>
          {customPct !== "" && Number(customPct) > 30 && (
            <Text style={[coStyles.errorMsg, { color: "#EF4444" }]}>
              Máximo permitido: 30%
            </Text>
          )}

          {/* Botões */}
          <View style={styles.modalActions}>
            <TouchableOpacity
              style={[styles.modalCancelBtn, { borderColor: colors.border, backgroundColor: colors.secondary }]}
              onPress={handleClose}
              disabled={loading}
            >
              <Text style={[styles.modalCancelText, { color: colors.foreground }]}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.modalSubmitBtn,
                {
                  backgroundColor: "#7C3AED",
                  opacity: (!isValid || loading) ? 0.5 : 1,
                  flex: 1.5,
                },
              ]}
              onPress={() => isValid && onSubmit(effectivePct)}
              disabled={!isValid || loading}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.modalSubmitText}>⚡ Enviar proposta</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ─── Buyer Counter-Offer Section (comprador vê a proposta) ───────────────────

function BuyerCounterOfferSection({
  originalAmount,
  counterAmount,
  counterPct,
  expiresAt,
  onAccept,
  onReject,
  accepting,
  rejecting,
  colors,
}: {
  originalAmount: number;
  counterAmount: number;
  counterPct: number;
  expiresAt: string | null;
  onAccept: () => void;
  onReject: () => void;
  accepting: boolean;
  rejecting: boolean;
  colors: any;
}) {
  const savings = originalAmount - counterAmount;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.03, duration: 800, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, []);

  return (
    <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
      <LinearGradient
        colors={["#1e0048", "#3B0764", "#4C1D95"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={coStyles.buyerCard}
      >
        {/* Decorative circles */}
        <View style={[coStyles.deco, coStyles.decoTL]} />
        <View style={[coStyles.deco, coStyles.decoBR]} />

        <View style={coStyles.buyerTop}>
          <View style={coStyles.buyerTag}>
            <Text style={coStyles.buyerTagEmoji}>🎁</Text>
            <Text style={coStyles.buyerTagText}>OFERTA ESPECIAL DO VENDEDOR</Text>
          </View>
        </View>

        <Text style={coStyles.buyerOrigPrice}>
          De{" "}
          <Text style={coStyles.buyerOrigStrike}>
            R$ {originalAmount.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
          </Text>
        </Text>

        <Text style={coStyles.buyerNewPrice}>
          R$ {counterAmount.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
        </Text>

        <View style={coStyles.savingsRow}>
          <View style={coStyles.savingsBadge}>
            <Text style={coStyles.savingsBadgeText}>
              💰 Você economiza {counterPct}% — R$ {savings.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </Text>
          </View>
        </View>

        {expiresAt && (
          <Text style={coStyles.expiryText}>
            ⏱ Válida até: {new Date(expiresAt).toLocaleString("pt-BR")}
          </Text>
        )}

        <View style={coStyles.buyerActions}>
          <TouchableOpacity
            style={[coStyles.rejectBtn, { opacity: rejecting ? 0.6 : 1 }]}
            onPress={onReject}
            disabled={rejecting || accepting}
          >
            {rejecting ? (
              <ActivityIndicator size="small" color="#EF4444" />
            ) : (
              <Text style={coStyles.rejectBtnText}>❌ Recusar</Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={[coStyles.acceptBtn, { opacity: accepting ? 0.6 : 1 }]}
            onPress={onAccept}
            disabled={accepting || rejecting}
          >
            {accepting ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={coStyles.acceptBtnText}>✅ Aceitar oferta</Text>
            )}
          </TouchableOpacity>
        </View>
      </LinearGradient>
    </Animated.View>
  );
}

// ─── Main hub screen ──────────────────────────────────────────────────────────

export default function NegotiationHubScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const { user, token } = useAuth();
  const { showXpToast } = useXpToast();

  const [disputeModalVisible, setDisputeModalVisible] = useState(false);
  const [proofModalVisible, setProofModalVisible] = useState(false);
  const [proofLoading, setProofLoading] = useState(false);

  // ── Counter-offer ────────────────────────────────────────────────────────
  const [counterOfferModalVisible, setCounterOfferModalVisible] = useState(false);
  const [counterOfferLoading, setCounterOfferLoading] = useState(false);
  const [counterAcceptLoading, setCounterAcceptLoading] = useState(false);
  const [counterRejectLoading, setCounterRejectLoading] = useState(false);

  // ── Payment initiation (buyer, status=accepted) ──────────────────────────
  const [pixLoading, setPixLoading] = useState(false);
  const [localPixData, setLocalPixData] = useState<{
    copyPaste: string;
    qrCodeBase64: string | null;
    expiresAt: string;
  } | null>(null);

  // ── Card payment modal ───────────────────────────────────────────────────
  const [cardModalVisible, setCardModalVisible] = useState(false);

  // ── Video upload (seller, status=pix_confirmed) ──────────────────────────
  const [videoModalVisible, setVideoModalVisible] = useState(false);
  const [videoLoading, setVideoLoading] = useState(false);
  const [ocrStatus, setOcrStatus] = useState<"idle" | "processing" | "approved" | "failed">("idle");

  // ── Review form (completed state) ────────────────────────────────────────
  const [reviewStars, setReviewStars] = useState(0);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewSubmitted, setReviewSubmitted] = useState(false);

  const {
    data: negotiation,
    isLoading,
    refetch,
  } = useGetNegotiationById(id ?? "", {
    query: { enabled: !!id, refetchInterval: 15000 } as any,
  });

  const { mutate: acceptNeg, isPending: accepting } = useAcceptNegotiation();
  const { mutate: rejectNeg, isPending: rejecting } = useRejectNegotiation();
  const { mutate: cancelNeg, isPending: cancelling } = useCancelNegotiation();
  const { mutate: sendProof, isPending: sendingProof } = useSendNegotiationProof();
  const { mutate: confirmNeg, isPending: confirming } = useConfirmNegotiation();
  const { mutate: openDispute, isPending: disputing } = useOpenDispute();
  const { mutate: submitReview, isPending: submittingReview } = useCreateReview();

  const isBuyer = negotiation?.buyerId === user?.id;
  const isSeller = negotiation?.sellerId === user?.id;
  const status = negotiation?.status ?? "";

  // ── Action handlers ──────────────────────────────────────────────────────

  function handleAccept() {
    Alert.alert("Aceitar negociação?", "A negociação será aberta. O comprador poderá negociar ou ir direto para o pagamento.", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Aceitar",
        onPress: () =>
          acceptNeg(
            { id: id! },
            {
              onSuccess: () => refetch(),
              onError: () => Alert.alert("Erro", "Não foi possível aceitar."),
            },
          ),
      },
    ]);
  }

  function handleReject() {
    Alert.alert("Rejeitar negociação?", "Esta ação é irreversível.", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Rejeitar",
        style: "destructive",
        onPress: () =>
          rejectNeg(
            { id: id! },
            {
              onSuccess: () => refetch(),
              onError: () => Alert.alert("Erro", "Não foi possível rejeitar."),
            },
          ),
      },
    ]);
  }

  function handleCancel() {
    Alert.alert("Cancelar negociação?", "Esta ação é irreversível.", [
      { text: "Não", style: "cancel" },
      {
        text: "Cancelar negociação",
        style: "destructive",
        onPress: () =>
          cancelNeg(
            { id: id!, data: {} },
            {
              onSuccess: () => refetch(),
              onError: () => Alert.alert("Erro", "Não foi possível cancelar."),
            },
          ),
      },
    ]);
  }

  function handleConfirmDelivery() {
    Alert.alert(
      "Confirmar recebimento?",
      "Ao confirmar, o pagamento será liberado para o vendedor. Esta ação é irreversível.",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Confirmar",
          onPress: () =>
            confirmNeg(
              { id: id! },
              {
                onSuccess: () => refetch(),
                onError: () => Alert.alert("Erro", "Não foi possível confirmar."),
              },
            ),
        },
      ],
    );
  }

  function handleDisputeSubmit(reason: string) {
    setDisputeModalVisible(false);
    openDispute(
      { id: id!, data: { reason } },
      {
        onSuccess: () => {
          refetch();
          Alert.alert("Disputa aberta", "Nossa equipe irá analisar em até 48h.");
        },
        onError: () => Alert.alert("Erro", "Não foi possível abrir a disputa."),
      },
    );
  }

  // ── Review submission (completed state) ─────────────────────────────────
  function handleSubmitReview() {
    if (reviewStars < 1) {
      Alert.alert("Atenção", "Selecione pelo menos 1 estrela.");
      return;
    }
    const cleanComment = reviewComment.trim().slice(0, 500);
    submitReview(
      { data: { negotiationId: id!, rating: reviewStars, comment: cleanComment || undefined } },
      {
        onSuccess: () => {
          setReviewSubmitted(true);
          showXpToast(20, "Avaliação enviada!");
        },
        onError: () => Alert.alert("Erro", "Não foi possível enviar a avaliação."),
      },
    );
  }

  // ── Initiate PIX payment (buyer, status=accepted) ────────────────────────
  async function handleInitiatePix() {
    if (!id || !token) return;
    setPixLoading(true);
    try {
      const res = await fetch(`${getApiUrl()}/api/negotiations/${id}/pay`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });
      if (!res.ok) {
        Alert.alert("Erro", "Não foi possível gerar o PIX. Tente novamente.");
        return;
      }
      const data = await res.json() as any;
      setLocalPixData({
        copyPaste: data.pixCopyPaste ?? "",
        qrCodeBase64: data.pixQrCode ?? null,
        expiresAt: data.pixExpiresAt ?? "",
      });
      refetch();
    } catch {
      Alert.alert("Erro", "Falha na conexão. Tente novamente.");
    } finally {
      setPixLoading(false);
    }
  }

  // ── Upload seller video proof (seller, status=pix_confirmed) ─────────────
  async function handleVideoUpload(videoUri: string) {
    if (!id || !token) return;
    setVideoLoading(true);
    try {
      const formData = new FormData();
      formData.append("video", {
        uri: videoUri,
        name: "proof.mp4",
        type: "video/mp4",
      } as any);
      const res = await fetch(`${getApiUrl()}/api/payments/${id}/seller-video`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      if (!res.ok) {
        Alert.alert("Erro", "Não foi possível enviar o vídeo. Tente novamente.");
        return;
      }
      setVideoModalVisible(false);
      setOcrStatus("processing");
      refetch();
      Alert.alert(
        "Vídeo enviado!",
        "Estamos validando o código de verificação no vídeo. Você será notificado em instantes.",
      );
    } catch {
      Alert.alert("Erro", "Falha ao enviar o vídeo.");
    } finally {
      setVideoLoading(false);
    }
  }

  async function handleProofSubmit(photoUri: string) {
    setProofLoading(true);
    try {
      sendProof(
        { id: id!, data: { screenshotUrl: photoUri } },
        {
          onSuccess: () => {
            setProofModalVisible(false);
            refetch();
            Alert.alert("Prova enviada!", "O comprador será notificado para confirmar o recebimento.");
          },
          onError: () => Alert.alert("Erro", "Não foi possível enviar a prova."),
          onSettled: () => setProofLoading(false),
        },
      );
    } catch {
      setProofLoading(false);
      Alert.alert("Erro", "Falha ao enviar.");
    }
  }

  // ── Counter-offer handlers ───────────────────────────────────────────────

  async function handleSendCounterOffer(discountPct: number) {
    if (!id || !token) return;
    setCounterOfferLoading(true);
    try {
      const res = await fetch(`${getApiUrl()}/api/negotiations/${id}/counter-offer`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ discountPct }),
      });
      if (!res.ok) {
        Alert.alert("Erro", "Não foi possível enviar a contra-proposta.");
        return;
      }
      setCounterOfferModalVisible(false);
      refetch();
      Alert.alert("⚡ Proposta enviada!", "O comprador foi notificado e tem 24h para responder.");
    } catch {
      Alert.alert("Erro", "Falha na conexão. Tente novamente.");
    } finally {
      setCounterOfferLoading(false);
    }
  }

  async function handleAcceptCounterOffer() {
    if (!id || !token) return;
    const neg = negotiation as any;
    Alert.alert(
      "Aceitar proposta?",
      `Novo valor: R$ ${Number(neg?.counterOfferAmount ?? 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })} (${neg?.counterOfferPct ?? 0}% de desconto). O valor da negociação será atualizado.`,
      [
        { text: "Não", style: "cancel" },
        {
          text: "Aceitar",
          onPress: async () => {
            setCounterAcceptLoading(true);
            try {
              const res = await fetch(`${getApiUrl()}/api/negotiations/${id}/accept-counter`, {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` },
              });
              if (!res.ok) {
                Alert.alert("Erro", "Não foi possível aceitar a proposta.");
                return;
              }
              refetch();
              Alert.alert("✅ Proposta aceita!", "O valor foi atualizado. Agora você pode ir para o pagamento.");
            } catch {
              Alert.alert("Erro", "Falha na conexão. Tente novamente.");
            } finally {
              setCounterAcceptLoading(false);
            }
          },
        },
      ],
    );
  }

  async function handleRejectCounterOffer() {
    if (!id || !token) return;
    Alert.alert(
      "Recusar proposta?",
      "A contra-proposta será recusada. A negociação continua em aberto.",
      [
        { text: "Não", style: "cancel" },
        {
          text: "Recusar",
          style: "destructive",
          onPress: async () => {
            setCounterRejectLoading(true);
            try {
              const res = await fetch(`${getApiUrl()}/api/negotiations/${id}/reject-counter`, {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` },
              });
              if (!res.ok) {
                Alert.alert("Erro", "Não foi possível recusar a proposta.");
                return;
              }
              refetch();
            } catch {
              Alert.alert("Erro", "Falha na conexão. Tente novamente.");
            } finally {
              setCounterRejectLoading(false);
            }
          },
        },
      ],
    );
  }

  // ── Render ────────────────────────────────────────────────────────────────

  const paddingTop = insets.top + (Platform.OS === "web" ? 67 : 0);
  const paddingBottom = insets.bottom + (Platform.OS === "web" ? 34 : 24);

  if (isLoading) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!negotiation) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: colors.background }]}>
        <Feather name="alert-circle" size={40} color={colors.mutedForeground} />
        <Text style={[styles.errorText, { color: colors.mutedForeground }]}>
          Negociação não encontrada
        </Text>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={[styles.backLink, { color: colors.primary }]}>Voltar</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <>
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={[
          styles.content,
          { paddingTop: paddingTop + 16, paddingBottom },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* ─ Header ─ */}
        <View style={styles.headerRow}>
          <TouchableOpacity
            style={[styles.backBtn, { backgroundColor: colors.secondary }]}
            onPress={() => router.back()}
          >
            <Feather name="arrow-left" size={20} color={colors.foreground} />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={[styles.headerTitle, { color: colors.foreground }]}>
              Negociação
            </Text>
            <Text style={[styles.headerSub, { color: colors.mutedForeground }]}>
              #{negotiation.id.slice(0, 8).toUpperCase()}
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.refreshBtn, { backgroundColor: colors.secondary }]}
            onPress={() => refetch()}
          >
            <Feather name="refresh-cw" size={16} color={colors.foreground} />
          </TouchableOpacity>
        </View>

        {/* ─ Status banner ─ */}
        <StatusBanner negotiation={negotiation} colors={colors} />

        {/* ─ Listing info ─ */}
        {negotiation.listing && (
          <View style={[styles.listingCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Feather name="package" size={18} color={colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.listingTitle, { color: colors.foreground }]} numberOfLines={2}>
                {negotiation.listing.title}
              </Text>
              <Text style={[styles.listingCode, { color: colors.mutedForeground }]}>
                Cód: {(negotiation.listing as any).listingCode ?? "—"}
              </Text>
            </View>
          </View>
        )}

        {/* ─ Timeline ─ */}
        <Timeline status={status} colors={colors} />

        {/* ─ Amount card ─ */}
        <AmountCard negotiation={negotiation} colors={colors} />

        {/* ─── Phase-specific sections ─── */}

        {/* ─── pending_acceptance: seller responde (Aceitar ou Rejeitar) ─── */}
        {isSeller && status === "pending_acceptance" && (
          <View style={[styles.sellerJudgeCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
              Responder à negociação
            </Text>
            <Text style={[styles.pixHint, { color: colors.mutedForeground }]}>
              Aceite para abrir a negociação ou rejeite para encerrar.
            </Text>
            <View style={styles.judgeActions}>
              <TouchableOpacity
                style={[styles.judgeBtn, { backgroundColor: "#EF444420", borderColor: "#EF4444", borderWidth: 1 }]}
                onPress={handleReject}
                disabled={rejecting}
              >
                {rejecting ? <ActivityIndicator size="small" color="#EF4444" /> : (
                  <Text style={[styles.judgeBtnText, { color: "#EF4444" }]}>Rejeitar</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.judgeBtn, { backgroundColor: colors.primary, flex: 1.4 }]}
                onPress={handleAccept}
                disabled={accepting}
              >
                {accepting ? <ActivityIndicator size="small" color={colors.primaryForeground} /> : (
                  <Text style={[styles.judgeBtnText, { color: colors.primaryForeground }]}>Aceitar</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* ─── accepted: contra-proposta ativa — quem FEZ vê "aguardando" ─── */}
        {status === "accepted" && !!(negotiation as any).counterOfferAt &&
          (negotiation as any).counterOfferByUserId === user?.id && (
          <View style={[styles.sellerJudgeCard, { backgroundColor: "#7C3AED15", borderColor: "#7C3AED50" }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Text style={{ fontSize: 20 }}>⚡</Text>
              <Text style={[styles.sectionTitle, { color: "#7C3AED" }]}>Contra-proposta enviada!</Text>
            </View>
            <Text style={[styles.pixHint, { color: "#7C3AED99" }]}>
              Você propôs {(negotiation as any).counterOfferPct}% de desconto →{" "}
              R$ {Number((negotiation as any).counterOfferAmount).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}.{" "}
              Aguardando resposta.
            </Text>
            {(negotiation as any).counterOfferExpiresAt && (
              <Text style={[styles.pixExpiry, { color: "#7C3AED" }]}>
                ⏱ Válida até:{" "}
                {new Date((negotiation as any).counterOfferExpiresAt).toLocaleString("pt-BR")}
              </Text>
            )}
          </View>
        )}

        {/* ─── accepted: contra-proposta ativa — quem RECEBEU vê Accept/Reject ─── */}
        {status === "accepted" && !!(negotiation as any).counterOfferAmount &&
          (negotiation as any).counterOfferByUserId !== null &&
          (negotiation as any).counterOfferByUserId !== user?.id && (
          <BuyerCounterOfferSection
            originalAmount={Number(negotiation.amount)}
            counterAmount={Number((negotiation as any).counterOfferAmount)}
            counterPct={Number((negotiation as any).counterOfferPct)}
            expiresAt={(negotiation as any).counterOfferExpiresAt ?? null}
            onAccept={handleAcceptCounterOffer}
            onReject={handleRejectCounterOffer}
            accepting={counterAcceptLoading}
            rejecting={counterRejectLoading}
            colors={colors}
          />
        )}

        {/* ─── accepted: sem contra-proposta ativa — ambos podem propor ─── */}
        {status === "accepted" && !(negotiation as any).counterOfferAt && (
          <View style={[styles.sellerJudgeCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Feather name="repeat" size={16} color="#7C3AED" />
              <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Negociação em aberto</Text>
            </View>
            <Text style={[styles.pixHint, { color: colors.mutedForeground }]}>
              Faça uma contra-proposta com desconto ou prossiga para o pagamento.
            </Text>
            <TouchableOpacity
              style={[styles.judgeBtn, { backgroundColor: "#7C3AED20", borderColor: "#7C3AED", borderWidth: 1, alignSelf: "flex-start", paddingHorizontal: 20 }]}
              onPress={() => setCounterOfferModalVisible(true)}
            >
              <Text style={[styles.judgeBtnText, { color: "#7C3AED" }]}>⚡ Contra-proposta</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* ─── accepted: comprador — opções de pagamento (sem contra-proposta ativa de/para ele) ─── */}
        {isBuyer && status === "accepted" && !(negotiation as any).counterOfferAt && !localPixData && (
          <PaymentChoiceSection
            colors={colors}
            loading={pixLoading}
            onPixChosen={handleInitiatePix}
            onCardChosen={() => setCardModalVisible(true)}
          />
        )}

        {/* PIX data: show QR/copy-paste after initiation or if already pix_pending */}
        {isBuyer && (status === "accepted" || status === "pix_pending") &&
          (localPixData || negotiation.pixCopyPaste) && (
          <InitiatedPixSection
            copyPaste={localPixData?.copyPaste ?? negotiation.pixCopyPaste ?? ""}
            qrCodeBase64={localPixData?.qrCodeBase64 ?? negotiation.pixQrCode ?? null}
            expiresAt={localPixData?.expiresAt ?? negotiation.pixExpiresAt?.toString() ?? null}
            colors={colors}
          />
        )}

        {/* Verification code + recording guide: seller sees when pix_confirmed */}
        {isSeller && status === "pix_confirmed" && (
          <VerificationCodeSection
            verificationCode={(negotiation as any).verificationCode ?? null}
            ocrStatus={ocrStatus}
            colors={colors}
            onUploadVideo={() => setVideoModalVisible(true)}
          />
        )}

        {/* Proof review: buyer sees this when proof_sent */}
        {isBuyer && status === "proof_sent" && (
          <ProofSentSection
            negotiation={negotiation}
            colors={colors}
            onConfirm={handleConfirmDelivery}
            onDispute={() => setDisputeModalVisible(true)}
          />
        )}

        {/* Completed state */}
        {(status === "completed" || status === "confirmed") && (
          <View style={[styles.completedCard, { backgroundColor: "#10B98120", borderColor: "#10B981" }]}>
            <Feather name="award" size={28} color="#10B981" />
            <Text style={[styles.completedTitle, { color: "#10B981" }]}>
              {status === "completed" ? "Negociação concluída!" : "Entrega confirmada!"}
            </Text>
            <Text style={[styles.completedSub, { color: "#10B981CC" }]}>
              {isSeller
                ? "O pagamento foi liberado para você. Obrigado!"
                : "Obrigado pela compra!"}
            </Text>

            {/* ── Inline review form ── */}
            {!reviewSubmitted ? (
              <View style={styles.reviewForm}>
                <Text style={[styles.reviewTitle, { color: "#10B981" }]}>
                  {isBuyer ? "Avalie o vendedor" : "Avalie o comprador"}
                </Text>
                <View style={styles.starsRow}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <TouchableOpacity key={n} onPress={() => setReviewStars(n)}>
                      <Feather
                        name="star"
                        size={28}
                        color={n <= reviewStars ? "#F59E0B" : "#10B98140"}
                      />
                    </TouchableOpacity>
                  ))}
                </View>
                <TextInput
                  style={[styles.reviewInput, { color: colors.foreground, borderColor: "#10B98160" }]}
                  placeholder="Comentário (opcional)"
                  placeholderTextColor="#10B98180"
                  value={reviewComment}
                  onChangeText={setReviewComment}
                  maxLength={500}
                  multiline
                />
                <TouchableOpacity
                  style={[styles.reviewBtn, { opacity: submittingReview ? 0.7 : 1 }]}
                  onPress={handleSubmitReview}
                  disabled={submittingReview}
                >
                  {submittingReview ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <Text style={styles.reviewBtnText}>Enviar avaliação</Text>
                  )}
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.reviewDone}>
                <Feather name="check-circle" size={20} color="#10B981" />
                <Text style={[styles.reviewDoneText, { color: "#10B981" }]}>Avaliação enviada!</Text>
              </View>
            )}
          </View>
        )}

        {/* Disputed state */}
        {status === "disputed" && (
          <View style={[styles.disputedCard, { backgroundColor: "#EF444420", borderColor: "#EF4444" }]}>
            <Feather name="alert-circle" size={24} color="#EF4444" />
            <Text style={[styles.disputedTitle, { color: "#EF4444" }]}>Disputa aberta</Text>
            <Text style={[styles.disputedSub, { color: "#EF4444CC" }]}>
              Nossa equipe está analisando. Você será notificado com a decisão em até 48h.
            </Text>
          </View>
        )}

        {/* Cancel button (buyer can cancel if pending_acceptance or accepted) */}
        {isBuyer && (status === "pending_acceptance" || status === "accepted") && (
          <TouchableOpacity
            style={[styles.cancelBtn, { borderColor: colors.border }]}
            onPress={handleCancel}
            disabled={cancelling}
          >
            {cancelling ? (
              <ActivityIndicator size="small" color={colors.mutedForeground} />
            ) : (
              <Text style={[styles.cancelBtnText, { color: colors.mutedForeground }]}>
                Cancelar negociação
              </Text>
            )}
          </TouchableOpacity>
        )}

        {/* Chat removido — negociação acontece nesta tela */}

        {/* Participants */}
        <View style={[styles.participantsCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Participantes</Text>
          {[
            { label: "Comprador", person: negotiation.buyer, icon: "shopping-cart" as const },
            { label: "Vendedor", person: negotiation.seller, icon: "package" as const },
          ].map(({ label, person, icon }) => (
            <View key={label} style={styles.participantRow}>
              <View style={[styles.participantAvatar, { backgroundColor: colors.secondary }]}>
                <Feather name={icon} size={14} color={colors.mutedForeground} />
              </View>
              <View>
                <Text style={[styles.participantLabel, { color: colors.mutedForeground }]}>{label}</Text>
                <Text style={[styles.participantName, { color: colors.foreground }]}>
                  {person?.name ?? "—"}
                </Text>
              </View>
            </View>
          ))}
        </View>

        {/* Timestamps */}
        <View style={[styles.datesCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Histórico</Text>
          {[
            { label: "Iniciado em", ts: negotiation.createdAt },
            { label: "Aceito em", ts: negotiation.acceptedAt },
            { label: "Pago em", ts: negotiation.paidAt },
            { label: "Prova enviada em", ts: negotiation.proofSentAt },
            { label: "Confirmado em", ts: negotiation.confirmedAt },
            { label: "Concluído em", ts: negotiation.completedAt },
            { label: "Cancelado em", ts: negotiation.cancelledAt },
          ]
            .filter((d) => !!d.ts)
            .map(({ label, ts }) => (
              <View key={label} style={styles.dateRow}>
                <Text style={[styles.dateLabel, { color: colors.mutedForeground }]}>{label}</Text>
                <Text style={[styles.dateValue, { color: colors.foreground }]}>
                  {new Date(ts!).toLocaleString("pt-BR")}
                </Text>
              </View>
            ))}
        </View>
      </ScrollView>

      {/* ─── Modals ─── */}
      <DisputeModal
        visible={disputeModalVisible}
        onClose={() => setDisputeModalVisible(false)}
        onSubmit={handleDisputeSubmit}
        colors={colors}
      />
      <ProofUploadModal
        visible={proofModalVisible}
        onClose={() => setProofModalVisible(false)}
        onSubmit={handleProofSubmit}
        colors={colors}
        loading={proofLoading || sendingProof}
      />
      <VideoUploadModal
        visible={videoModalVisible}
        onClose={() => setVideoModalVisible(false)}
        onSubmit={handleVideoUpload}
        colors={colors}
        loading={videoLoading}
      />
      {negotiation && (
        <CardPaymentModal
          visible={cardModalVisible}
          negotiationId={negotiation.id}
          amount={Number(negotiation.amount)}
          onClose={() => setCardModalVisible(false)}
          onSuccess={() => { setCardModalVisible(false); refetch(); }}
          colors={colors}
          token={token ?? ""}
        />
      )}
      {negotiation && (
        <CounterOfferModal
          visible={counterOfferModalVisible}
          onClose={() => setCounterOfferModalVisible(false)}
          onSubmit={handleSendCounterOffer}
          originalAmount={Number(negotiation.amount)}
          colors={colors}
          loading={counterOfferLoading}
        />
      )}
    </>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 16, gap: 16 },
  loadingContainer: { flex: 1, justifyContent: "center", alignItems: "center", gap: 16 },
  errorText: { fontSize: 16, fontFamily: "DMSans_400Regular" },
  backLink: { fontSize: 15, fontFamily: "DMSans_600SemiBold" },

  headerRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  backBtn: { width: 40, height: 40, borderRadius: 12, justifyContent: "center", alignItems: "center" },
  refreshBtn: { width: 40, height: 40, borderRadius: 12, justifyContent: "center", alignItems: "center" },
  headerCenter: { flex: 1 },
  headerTitle: { fontSize: 20, fontFamily: "Syne_700Bold" },
  headerSub: { fontSize: 12, fontFamily: "DMSans_400Regular" },

  statusBanner: {
    borderRadius: 16,
    padding: 20,
    alignItems: "center",
    gap: 8,
  },
  statusBannerLabel: { fontSize: 17, fontFamily: "Syne_700Bold", textAlign: "center" },
  statusBannerDesc: { fontSize: 13, fontFamily: "DMSans_400Regular", textAlign: "center", lineHeight: 20 },

  listingCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  listingTitle: { fontSize: 14, fontFamily: "DMSans_600SemiBold", lineHeight: 20 },
  listingCode: { fontSize: 12, fontFamily: "DMSans_400Regular" },

  timelineCard: { borderRadius: 14, borderWidth: 1, padding: 16, gap: 0 },
  timelineRow: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  timelineLeft: { alignItems: "center", width: 28 },
  timelineDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    justifyContent: "center",
    alignItems: "center",
  },
  timelineLine: { width: 2, flex: 1, minHeight: 20, marginVertical: 2 },
  timelineLabel: { fontSize: 14, lineHeight: 28 },

  amountCard: { borderRadius: 14, borderWidth: 1, padding: 16, gap: 10 },
  amountRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  amountDivider: { height: 1 },
  amountLabel: { fontSize: 13, fontFamily: "DMSans_400Regular" },
  amountValue: { fontSize: 14, fontFamily: "DMSans_500Medium" },
  amountTotal: { fontSize: 18, fontFamily: "Syne_700Bold" },
  sectionTitle: { fontSize: 15, fontFamily: "DMSans_600SemiBold" },

  pixCard: { borderRadius: 14, borderWidth: 1, padding: 16, gap: 12 },
  pixHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  pixHint: { fontSize: 13, fontFamily: "DMSans_400Regular", lineHeight: 20 },
  qrContainer: { alignItems: "center", gap: 8, paddingVertical: 8 },
  qrImage: { width: 200, height: 200, borderRadius: 8 },
  qrHint: { fontSize: 12, fontFamily: "DMSans_400Regular" },
  pixDivider: { height: 1, alignItems: "center", justifyContent: "center", marginVertical: 4 },
  pixDividerText: { fontSize: 11, fontFamily: "DMSans_400Regular", paddingHorizontal: 10, position: "absolute" },
  pixCodeBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
  },
  pixCode: { fontSize: 12, fontFamily: "DMSans_400Regular", lineHeight: 18 },
  pixNoCode: {
    flexDirection: "row",
    gap: 10,
    padding: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  copyBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 12,
    gap: 8,
  },
  copyBtnText: { fontSize: 14, fontFamily: "DMSans_600SemiBold" },
  pixExpiry: { fontSize: 12, fontFamily: "DMSans_400Regular", textAlign: "center" },
  confirmPixBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    borderRadius: 12,
    gap: 8,
  },
  confirmPixBtnText: { fontSize: 15, fontFamily: "DMSans_600SemiBold" },

  proofCard: { borderRadius: 14, borderWidth: 1, padding: 16, gap: 12 },
  proofImage: { width: "100%", height: 200, borderRadius: 12, borderWidth: 1 },
  proofActions: { flexDirection: "row", gap: 10 },
  proofBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 12,
    gap: 6,
  },
  proofBtnText: { fontSize: 13, fontFamily: "DMSans_600SemiBold" },

  sellerActionCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  sendProofBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  sendProofBtnText: { fontSize: 13, fontFamily: "DMSans_600SemiBold" },

  sellerJudgeCard: { borderRadius: 14, borderWidth: 1, padding: 16, gap: 12 },
  judgeActions: { flexDirection: "row", gap: 10 },
  judgeBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    borderRadius: 12,
  },
  judgeBtnText: { fontSize: 14, fontFamily: "DMSans_600SemiBold" },

  completedCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    alignItems: "center",
    gap: 8,
  },
  completedTitle: { fontSize: 18, fontFamily: "Syne_700Bold" },
  completedSub: { fontSize: 13, fontFamily: "DMSans_400Regular", textAlign: "center", lineHeight: 20 },

  reviewForm: { width: "100%", gap: 10, marginTop: 4 },
  reviewTitle: { fontSize: 14, fontFamily: "DMSans_600SemiBold", textAlign: "center" },
  starsRow: { flexDirection: "row", justifyContent: "center", gap: 8 },
  reviewInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    fontFamily: "DMSans_400Regular",
    minHeight: 60,
    textAlignVertical: "top",
    color: "#10B981",
  },
  reviewBtn: {
    backgroundColor: "#10B981",
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  reviewBtnText: { fontSize: 14, fontFamily: "DMSans_600SemiBold", color: "#fff" },
  reviewDone: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 },
  reviewDoneText: { fontSize: 14, fontFamily: "DMSans_500Medium" },

  disputedCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    alignItems: "center",
    gap: 8,
  },
  disputedTitle: { fontSize: 16, fontFamily: "Syne_700Bold" },
  disputedSub: { fontSize: 13, fontFamily: "DMSans_400Regular", textAlign: "center", lineHeight: 20 },

  cancelBtn: {
    alignItems: "center",
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  cancelBtnText: { fontSize: 14, fontFamily: "DMSans_500Medium" },

  chatBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 8,
  },
  chatBtnText: { flex: 1, fontSize: 14, fontFamily: "DMSans_600SemiBold" },

  participantsCard: { borderRadius: 14, borderWidth: 1, padding: 16, gap: 12 },
  participantRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  participantAvatar: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  participantLabel: { fontSize: 11, fontFamily: "DMSans_400Regular" },
  participantName: { fontSize: 14, fontFamily: "DMSans_600SemiBold" },

  datesCard: { borderRadius: 14, borderWidth: 1, padding: 16, gap: 8 },
  dateRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  dateLabel: { fontSize: 12, fontFamily: "DMSans_400Regular" },
  dateValue: { fontSize: 12, fontFamily: "DMSans_500Medium" },

  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: "#00000080",
    justifyContent: "flex-end",
  },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    gap: 16,
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#6B728060",
    alignSelf: "center",
    marginBottom: 4,
  },
  modalTitle: { fontSize: 18, fontFamily: "Syne_700Bold" },
  modalSubtitle: { fontSize: 13, fontFamily: "DMSans_400Regular", lineHeight: 20 },
  reasonInput: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    minHeight: 100,
  },
  reasonText: { fontSize: 14, fontFamily: "DMSans_400Regular", lineHeight: 22 },
  modalActions: { flexDirection: "row", gap: 10, paddingBottom: 8 },
  // ── Card payment ─────────────────────────────────────────────────────────
  cardLabel: { fontSize: 12, fontFamily: "DMSans_600SemiBold", marginBottom: 4 },
  cardInput: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 12,
  },
  cardInputText: { flex: 1, fontSize: 15, fontFamily: "DMSans_400Regular" },
  cardRow: { flexDirection: "row", gap: 12 },
  installmentsRow: { flexDirection: "row", gap: 8, paddingBottom: 4 },
  installmentChip: {
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  installmentChipText: { fontSize: 12, fontFamily: "DMSans_500Medium" },

  // ── Payment choice ──────────────────────────────────────────────────────
  paymentOptionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 16,
  },
  paymentOptionTitle: { fontSize: 14, fontFamily: "DMSans_600SemiBold" },
  paymentOptionSub: { fontSize: 12, fontFamily: "DMSans_400Regular", marginTop: 2 },
  comingSoonBadge: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  comingSoonText: { fontSize: 11, fontFamily: "DMSans_600SemiBold" },

  // ── PIX info box ─────────────────────────────────────────────────────────
  pixInfoBox: {
    flexDirection: "row",
    gap: 10,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "flex-start",
  },

  // ── Verification code ────────────────────────────────────────────────────
  codeBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    alignItems: "center",
    gap: 8,
  },
  codeText: {
    fontSize: 28,
    fontFamily: "Syne_700Bold",
    color: "#8B5CF6",
    letterSpacing: 3,
  },
  codeHint: { fontSize: 12, fontFamily: "DMSans_400Regular", textAlign: "center" },

  // ── Recording guide steps ────────────────────────────────────────────────
  guideStep: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  guideIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
    flexShrink: 0,
  },
  guideStepTitle: { fontSize: 13, fontFamily: "DMSans_600SemiBold" },
  guideStepDesc: { fontSize: 12, fontFamily: "DMSans_400Regular", lineHeight: 18 },

  // ── OCR status box ───────────────────────────────────────────────────────
  ocrStatus: {
    flexDirection: "row",
    gap: 10,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
  },

  // ── Upload video button ──────────────────────────────────────────────────
  uploadVideoBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    borderRadius: 14,
    gap: 10,
  },

  // ── Video modal ──────────────────────────────────────────────────────────
  videoSelectedBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  videoPickBtn: {
    alignItems: "center",
    gap: 8,
    padding: 24,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: "dashed",
  },

  modalCancelBtn: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  modalCancelText: { fontSize: 14, fontFamily: "DMSans_600SemiBold" },
  modalSubmitBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    borderRadius: 12,
  },
  modalSubmitText: { fontSize: 14, fontFamily: "DMSans_600SemiBold", color: "#fff" },

  proofPreviewContainer: { alignItems: "center", gap: 10 },
  proofPreview: { width: "100%", height: 180, borderRadius: 12, borderWidth: 2 },
  changeBtn: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
  },
  changeBtnText: { fontSize: 13, fontFamily: "DMSans_500Medium" },
  photoOptions: { flexDirection: "row", gap: 12 },
  photoOptionBtn: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 20,
    borderRadius: 14,
    borderWidth: 1,
    gap: 8,
  },
  photoOptionText: { fontSize: 13, fontFamily: "DMSans_600SemiBold" },
});

// ─── Counter-offer styles ─────────────────────────────────────────────────────

const coStyles = StyleSheet.create({
  // Modal do vendedor
  counterHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
  },
  counterHeaderEmoji: { fontSize: 24 },
  counterHeaderTitle: { fontSize: 16, fontFamily: "Syne_700Bold", color: "#fff" },
  counterHeaderSub: { fontSize: 12, fontFamily: "DMSans_400Regular", color: "rgba(255,255,255,0.75)" },

  priceRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  priceLabel: { fontSize: 12, fontFamily: "DMSans_400Regular" },
  priceOrig: { fontSize: 15, fontFamily: "DMSans_500Medium", textDecorationLine: "line-through" },
  savingsTag: {
    backgroundColor: "#10B98120",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  savingsText: { fontSize: 11, fontFamily: "DMSans_700Bold", color: "#10B981" },

  finalCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    alignItems: "center",
    marginBottom: 16,
  },
  finalLabel: { fontSize: 11, fontFamily: "DMSans_400Regular", marginBottom: 4 },
  finalPrice: { fontSize: 26, fontFamily: "Syne_800ExtraBold" },

  sectionLabel: { fontSize: 13, fontFamily: "DMSans_600SemiBold", marginBottom: 8 },

  chipsRow: { flexDirection: "row", gap: 8, marginBottom: 16, flexWrap: "wrap" },
  chip: {
    flex: 1,
    minWidth: 70,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
    alignItems: "center",
    gap: 4,
  },
  chipPct: { fontSize: 16, fontFamily: "Syne_700Bold" },
  chipAmount: { fontSize: 10, fontFamily: "DMSans_400Regular" },

  customInput: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 4,
  },
  customInputText: { flex: 1, fontSize: 18, fontFamily: "Syne_700Bold" },
  customSuffix: { fontSize: 18, fontFamily: "DMSans_500Medium" },
  errorMsg: { fontSize: 12, fontFamily: "DMSans_400Regular", marginBottom: 8 },

  // Seção do comprador
  buyerCard: {
    borderRadius: 20,
    padding: 20,
    gap: 10,
    overflow: "hidden",
    marginBottom: 4,
    elevation: 8,
    shadowColor: "#7C3AED",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
  },
  deco: {
    position: "absolute",
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: "rgba(255,255,255,0.04)",
  },
  decoTL: { top: -80, left: -60 },
  decoBR: { bottom: -80, right: -40 },

  buyerTop: {},
  buyerTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  buyerTagEmoji: { fontSize: 14 },
  buyerTagText: {
    fontSize: 10,
    fontFamily: "DMSans_700Bold",
    color: "#fff",
    letterSpacing: 0.8,
  },

  buyerOrigPrice: { fontSize: 13, fontFamily: "DMSans_400Regular", color: "rgba(255,255,255,0.6)" },
  buyerOrigStrike: { textDecorationLine: "line-through" },

  buyerNewPrice: { fontSize: 36, fontFamily: "Syne_800ExtraBold", color: "#fff" },

  savingsRow: {},
  savingsBadge: {
    backgroundColor: "#10B98125",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: "#10B98150",
  },
  savingsBadgeText: { fontSize: 13, fontFamily: "DMSans_700Bold", color: "#4ADE80" },

  expiryText: { fontSize: 11, fontFamily: "DMSans_400Regular", color: "rgba(255,255,255,0.5)" },

  buyerActions: { flexDirection: "row", gap: 10, marginTop: 4 },
  rejectBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    backgroundColor: "#EF444420",
    borderWidth: 1,
    borderColor: "#EF4444",
  },
  rejectBtnText: { fontSize: 14, fontFamily: "DMSans_700Bold", color: "#EF4444" },
  acceptBtn: {
    flex: 1.6,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    backgroundColor: "#10B981",
  },
  acceptBtnText: { fontSize: 14, fontFamily: "DMSans_700Bold", color: "#fff" },
});
