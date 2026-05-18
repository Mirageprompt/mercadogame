import React, { useEffect, useRef } from "react";
import { View, Text, StyleSheet, TouchableOpacity, Animated, Platform } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/hooks/useColors";

export default function ApprovedScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const scaleAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      tension: 80,
      friction: 6,
      useNativeDriver: true,
    }).start();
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
            {
              backgroundColor: `${colors.primary}20`,
              borderColor: colors.primary,
              transform: [{ scale: scaleAnim }],
            },
          ]}
        >
          <Feather name="check-circle" size={52} color={colors.primary} />
        </Animated.View>

        <Text style={[styles.title, { color: colors.foreground }]}>
          Conta aprovada!
        </Text>
        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          Bem-vindo ao MercadoGame! Sua identidade foi verificada e você já pode comprar e vender com segurança total.
        </Text>

        <View style={[styles.xpCard, { backgroundColor: colors.card, borderColor: colors.accent }]}>
          <Feather name="zap" size={20} color={colors.accent} />
          <View>
            <Text style={[styles.xpTitle, { color: colors.accent }]}>+100 XP de boas-vindas!</Text>
            <Text style={[styles.xpSub, { color: colors.mutedForeground }]}>Sua jornada começa agora</Text>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.startBtn, { backgroundColor: colors.primary }]}
          onPress={() => router.replace("/(tabs)")}
        >
          <Text style={[styles.startBtnText, { color: colors.primaryForeground }]}>
            Explorar o marketplace
          </Text>
          <Feather name="arrow-right" size={18} color={colors.primaryForeground} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 24 },
  content: { flex: 1, alignItems: "center", justifyContent: "center", gap: 28 },
  iconContainer: {
    width: 120,
    height: 120,
    borderRadius: 36,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
  },
  title: { fontSize: 28, fontFamily: "Syne_700Bold", textAlign: "center" },
  subtitle: {
    fontSize: 14,
    fontFamily: "DMSans_400Regular",
    textAlign: "center",
    lineHeight: 22,
  },
  xpCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    width: "100%",
  },
  xpTitle: { fontSize: 15, fontFamily: "DMSans_600SemiBold" },
  xpSub: { fontSize: 12, fontFamily: "DMSans_400Regular" },
  startBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    borderRadius: 14,
    gap: 8,
    width: "100%",
    marginTop: 8,
  },
  startBtnText: { fontSize: 16, fontFamily: "DMSans_600SemiBold" },
});
