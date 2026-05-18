import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Image,
  Platform,
  ScrollView,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/contexts/AuthContext";
import { getApiUrl } from "@/lib/api-url";

export default function VerifyScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const { user, token, updateUser } = useAuth();

  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function pickPhoto() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      setPhotoUri(result.assets[0].uri);
    }
  }

  async function takePhoto() {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Permissão necessária", "Precisamos da câmera para tirar a foto do cartão.");
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      setPhotoUri(result.assets[0].uri);
    }
  }

  async function handleSubmit() {
    if (!photoUri) {
      Alert.alert("Atenção", "Selecione uma foto do cartão do seu personagem");
      return;
    }

    setLoading(true);
    try {
      // Upload photo to backend (using local URI as placeholder)
      const response = await fetch(
        `${getApiUrl()}/api/users/me/card-photo`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token ?? ""}`,
          },
          body: JSON.stringify({ photoUrl: photoUri }),
        },
      );

      if (!response.ok) {
        Alert.alert("Erro", "Falha ao enviar a foto. Tente novamente.");
        return;
      }

      await updateUser({ verificationStatus: "pending", cardPhotoUrl: photoUri });
      router.replace("/(auth)/pending");
    } catch {
      Alert.alert("Erro", "Falha na conexão. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: insets.top + (Platform.OS === "web" ? 67 : 40),
          paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 40),
        },
      ]}
    >
      <View style={[styles.iconBadge, { backgroundColor: colors.secondary }]}>
        <Feather name="shield" size={32} color={colors.primary} />
      </View>

      <Text style={[styles.title, { color: colors.foreground }]}>
        Verificação de identidade
      </Text>
      <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
        Tire uma foto do cartão do seu personagem no jogo para verificarmos sua identidade. A análise leva até 24h.
      </Text>

      {/* Photo picker */}
      {photoUri ? (
        <View style={styles.previewContainer}>
          <Image
            source={{ uri: photoUri }}
            style={[styles.preview, { borderColor: colors.primary }]}
            resizeMode="cover"
          />
          <TouchableOpacity
            style={[styles.changePhotoBtn, { borderColor: colors.border }]}
            onPress={pickPhoto}
          >
            <Text style={[styles.changePhotoText, { color: colors.foreground }]}>
              Trocar foto
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.photoOptions}>
          <TouchableOpacity
            style={[styles.photoOption, { backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={takePhoto}
          >
            <Feather name="camera" size={28} color={colors.primary} />
            <Text style={[styles.photoOptionText, { color: colors.foreground }]}>Câmera</Text>
            <Text style={[styles.photoOptionSub, { color: colors.mutedForeground }]}>Tirar foto agora</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.photoOption, { backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={pickPhoto}
          >
            <Feather name="image" size={28} color={colors.accent} />
            <Text style={[styles.photoOptionText, { color: colors.foreground }]}>Galeria</Text>
            <Text style={[styles.photoOptionSub, { color: colors.mutedForeground }]}>Escolher foto</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={[styles.infoBox, { backgroundColor: colors.secondary }]}>
        <Feather name="info" size={16} color={colors.primary} />
        <Text style={[styles.infoText, { color: colors.secondaryForeground }]}>
          O cartão deve mostrar claramente o nome e ID do personagem. Fotos borradas ou inválidas serão rejeitadas.
        </Text>
      </View>

      <TouchableOpacity
        style={[
          styles.submitBtn,
          { backgroundColor: photoUri ? colors.primary : colors.secondary, opacity: loading ? 0.7 : 1 },
        ]}
        onPress={handleSubmit}
        disabled={!photoUri || loading}
      >
        <Text style={[styles.submitBtnText, { color: photoUri ? colors.primaryForeground : colors.mutedForeground }]}>
          {loading ? "Enviando..." : "Enviar para análise"}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        onPress={() => router.replace("/(auth)/pending")}
      >
        <Text style={[styles.skipText, { color: colors.mutedForeground }]}>
          Enviar depois
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 24, flexGrow: 1, alignItems: "center", gap: 24 },
  iconBadge: {
    width: 80,
    height: 80,
    borderRadius: 24,
    justifyContent: "center",
    alignItems: "center",
  },
  title: { fontSize: 24, fontFamily: "Syne_700Bold", textAlign: "center" },
  subtitle: { fontSize: 14, fontFamily: "DMSans_400Regular", textAlign: "center", lineHeight: 22 },
  previewContainer: { alignItems: "center", gap: 12, width: "100%" },
  preview: { width: "100%", height: 200, borderRadius: 16, borderWidth: 2 },
  changePhotoBtn: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 10,
    borderWidth: 1,
  },
  changePhotoText: { fontSize: 14, fontFamily: "DMSans_500Medium" },
  photoOptions: {
    flexDirection: "row",
    gap: 16,
    width: "100%",
  },
  photoOption: {
    flex: 1,
    alignItems: "center",
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
    gap: 8,
  },
  photoOptionText: { fontSize: 15, fontFamily: "DMSans_600SemiBold" },
  photoOptionSub: { fontSize: 12, fontFamily: "DMSans_400Regular" },
  infoBox: {
    flexDirection: "row",
    gap: 10,
    padding: 14,
    borderRadius: 12,
    width: "100%",
    alignItems: "flex-start",
  },
  infoText: { flex: 1, fontSize: 13, fontFamily: "DMSans_400Regular", lineHeight: 20 },
  submitBtn: {
    width: "100%",
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: "center",
  },
  submitBtnText: { fontSize: 16, fontFamily: "DMSans_600SemiBold" },
  skipText: { fontSize: 14, fontFamily: "DMSans_400Regular" },
});
