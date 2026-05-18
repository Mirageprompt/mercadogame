import React, { useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Platform,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/contexts/AuthContext";
import { getApiUrl } from "@/lib/api-url";

export default function PendingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const { updateUser, user, token } = useAuth();
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.1, duration: 1000, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 1000, useNativeDriver: true }),
      ]),
    ).start();
  }, []);

  // Poll for verification status
  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        const response = await fetch(
          `${getApiUrl()}/api/auth/me`,
          { headers: { Authorization: `Bearer ${token ?? ""}` } },
        );
        if (response.ok) {
          const data = await response.json();
          if (data.verificationStatus === "approved") {
            await updateUser({ verificationStatus: "approved" });
            router.replace("/(auth)/approved");
          }
        }
      } catch {
        // Ignore polling errors
      }
    }, 30000); // Poll every 30 seconds

    return () => clearInterval(interval);
  }, []);

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.background,
          paddingTop: insets.top + (Platform.OS === "web" ? 67 : 40),
          paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 40),
        },
      ]}
    >
      <View style={styles.content}>
        <Animated.View
          style={[
            styles.iconContainer,
            { backgroundColor: colors.secondary, transform: [{ scale: pulseAnim }] },
          ]}
        >
          <Feather name="clock" size={40} color={colors.accent} />
        </Animated.View>

        <Text style={[styles.title, { color: colors.foreground }]}>
          Verificação em andamento
        </Text>
        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          Nossa equipe está analisando o seu cartão de personagem. Isso pode levar até{" "}
          <Text style={{ color: colors.accent, fontFamily: "DMSans_600SemiBold" }}>24 horas</Text>.
        </Text>

        <View style={styles.statusCards}>
          {[
            { step: 1, label: "Cadastro realizado", done: true },
            { step: 2, label: "Foto do cartão enviada", done: !!user?.cardPhotoUrl },
            { step: 3, label: "Análise pela equipe", done: false, active: true },
            { step: 4, label: "Conta aprovada", done: false },
          ].map((s) => (
            <View
              key={s.step}
              style={[
                styles.statusCard,
                {
                  backgroundColor: s.done ? `${colors.primary}20` : s.active ? `${colors.accent}20` : colors.card,
                  borderColor: s.done ? colors.primary : s.active ? colors.accent : colors.border,
                },
              ]}
            >
              <View
                style={[
                  styles.stepDot,
                  {
                    backgroundColor: s.done ? colors.primary : s.active ? colors.accent : colors.muted,
                  },
                ]}
              >
                {s.done ? (
                  <Feather name="check" size={12} color={colors.primaryForeground} />
                ) : (
                  <Text style={[styles.stepNum, { color: s.active ? colors.accentForeground : colors.mutedForeground }]}>
                    {s.step}
                  </Text>
                )}
              </View>
              <Text
                style={[
                  styles.stepLabel,
                  { color: s.done ? colors.primary : s.active ? colors.accent : colors.mutedForeground },
                ]}
              >
                {s.label}
              </Text>
            </View>
          ))}
        </View>

        <View style={[styles.infoBox, { backgroundColor: colors.secondary }]}>
          <Feather name="bell" size={16} color={colors.primary} />
          <Text style={[styles.infoText, { color: colors.secondaryForeground }]}>
            Você receberá uma notificação assim que sua conta for aprovada ou reprovada.
          </Text>
        </View>
      </View>

      <TouchableOpacity
        style={[styles.communityBtn, { borderColor: colors.primary }]}
        onPress={() => {}}
      >
        <Feather name="external-link" size={16} color={colors.primary} />
        <Text style={[styles.communityBtnText, { color: colors.primary }]}>
          Entrar na comunidade oficial
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 24 },
  content: { flex: 1, alignItems: "center", justifyContent: "center", gap: 24 },
  iconContainer: {
    width: 100,
    height: 100,
    borderRadius: 30,
    justifyContent: "center",
    alignItems: "center",
  },
  title: { fontSize: 24, fontFamily: "Syne_700Bold", textAlign: "center" },
  subtitle: {
    fontSize: 14,
    fontFamily: "DMSans_400Regular",
    textAlign: "center",
    lineHeight: 22,
  },
  statusCards: { width: "100%", gap: 10 },
  statusCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    gap: 12,
  },
  stepDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  stepNum: { fontSize: 12, fontFamily: "DMSans_600SemiBold" },
  stepLabel: { fontSize: 14, fontFamily: "DMSans_500Medium" },
  infoBox: {
    flexDirection: "row",
    gap: 10,
    padding: 14,
    borderRadius: 12,
    width: "100%",
    alignItems: "flex-start",
  },
  infoText: { flex: 1, fontSize: 13, fontFamily: "DMSans_400Regular", lineHeight: 20 },
  communityBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 8,
    marginBottom: 16,
  },
  communityBtnText: { fontSize: 15, fontFamily: "DMSans_500Medium" },
});
