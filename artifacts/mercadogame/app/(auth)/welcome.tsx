import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  Platform,
  Linking,
} from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/hooks/useColors";

// URL da comunidade oficial — altere para o link do Discord/WhatsApp do seu servidor
const COMMUNITY_URL = "https://discord.gg/mercadogame";

const { width, height } = Dimensions.get("window");

export default function WelcomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useColors();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <LinearGradient
        colors={["#0B0F1A", "#0D1B2E", "#0B0F1A"]}
        style={StyleSheet.absoluteFill}
      />

      {/* Glowing orb background */}
      <View
        style={[
          styles.orb,
          { backgroundColor: colors.primary, top: height * 0.25 },
        ]}
      />

      <View
        style={[
          styles.content,
          {
            paddingTop: insets.top + (Platform.OS === "web" ? 67 : 20),
            paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 20),
          },
        ]}
      >
        {/* Logo area */}
        <View style={styles.logoArea}>
          <View style={[styles.logoBox, { borderColor: colors.primary }]}>
            <Text style={[styles.logoText, { color: colors.primary }]}>MG</Text>
          </View>
          <Text style={[styles.appName, { color: colors.foreground }]}>
            MercadoGame
          </Text>
          <Text style={[styles.tagline, { color: colors.mutedForeground }]}>
            O marketplace oficial para comunidades de Roleplay
          </Text>
        </View>

        {/* Feature highlights */}
        <View style={styles.features}>
          {[
            { icon: "shield", text: "Escrow seguro em todas as negociações" },
            { icon: "check-circle", text: "Verificação de identidade obrigatória" },
            { icon: "award", text: "Sistema de reputação e gamificação" },
          ].map((f, i) => (
            <View key={i} style={styles.featureRow}>
              <View style={[styles.featureIcon, { backgroundColor: colors.secondary }]}>
                <Feather name={f.icon as "shield"} size={16} color={colors.primary} />
              </View>
              <Text style={[styles.featureText, { color: colors.secondaryForeground }]}>
                {f.text}
              </Text>
            </View>
          ))}
        </View>

        {/* CTA buttons */}
        <View style={styles.buttons}>
          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
            onPress={() => router.push("/(auth)/register")}
          >
            <Text style={[styles.primaryBtnText, { color: colors.primaryForeground }]}>
              Criar conta grátis
            </Text>
            <Feather name="arrow-right" size={18} color={colors.primaryForeground} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.secondaryBtn, { borderColor: colors.border }]}
            onPress={() => router.push("/(auth)/login")}
          >
            <Text style={[styles.secondaryBtnText, { color: colors.foreground }]}>
              Já tenho conta
            </Text>
          </TouchableOpacity>
        </View>

        {/* Community button */}
        <TouchableOpacity
          style={[styles.communityBtn, { borderColor: colors.border }]}
          onPress={() => Linking.openURL(COMMUNITY_URL)}
        >
          <Feather name="message-circle" size={15} color={colors.mutedForeground} />
          <Text style={[styles.communityText, { color: colors.mutedForeground }]}>
            Entrar na comunidade oficial
          </Text>
          <Feather name="external-link" size={13} color={colors.mutedForeground} />
        </TouchableOpacity>

        <Text style={[styles.footer, { color: colors.mutedForeground }]}>
          Ao continuar você aceita nossos{" "}
          <Text style={{ color: colors.primary }}>Termos de Uso</Text>
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  orb: {
    position: "absolute",
    width: 300,
    height: 300,
    borderRadius: 150,
    opacity: 0.08,
    alignSelf: "center",
    filter: "blur(80px)",
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: "space-between",
  },
  logoArea: {
    alignItems: "center",
    paddingTop: 40,
  },
  logoBox: {
    width: 80,
    height: 80,
    borderRadius: 24,
    borderWidth: 2,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  logoText: {
    fontSize: 32,
    fontFamily: "Syne_700Bold",
  },
  appName: {
    fontSize: 28,
    fontFamily: "Syne_700Bold",
    marginBottom: 8,
  },
  tagline: {
    fontSize: 15,
    fontFamily: "DMSans_400Regular",
    textAlign: "center",
    lineHeight: 22,
  },
  features: {
    gap: 12,
  },
  featureRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  featureIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  featureText: {
    fontSize: 14,
    fontFamily: "DMSans_400Regular",
    flex: 1,
  },
  buttons: {
    gap: 12,
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    borderRadius: 14,
    gap: 8,
  },
  primaryBtnText: {
    fontSize: 16,
    fontFamily: "DMSans_600SemiBold",
  },
  secondaryBtn: {
    alignItems: "center",
    paddingVertical: 16,
    borderRadius: 14,
    borderWidth: 1,
  },
  secondaryBtnText: {
    fontSize: 16,
    fontFamily: "DMSans_500Medium",
  },
  communityBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
  },
  communityText: {
    fontSize: 13,
    fontFamily: "DMSans_400Regular",
  },
  footer: {
    textAlign: "center",
    fontSize: 12,
    fontFamily: "DMSans_400Regular",
  },
});
