import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Alert,
  ActivityIndicator,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/contexts/AuthContext";
import { getApiUrl } from "@/lib/api-url";

export default function EditProfileScreen() {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const router = useRouter();
  const { user, token, updateUser } = useAuth();

  const [name, setName] = useState(user?.name ?? "");
  const [profilePhotoUrl, setProfilePhotoUrl] = useState(user?.profilePhotoUrl ?? "");
  const [saving, setSaving] = useState(false);

  const paddingTop = insets.top + (Platform.OS === "web" ? 16 : 0);

  async function handleSave() {
    const trimmed = name.trim();
    if (!trimmed || trimmed.length < 2) {
      Alert.alert("Nome inválido", "O nome deve ter pelo menos 2 caracteres.");
      return;
    }

    const cleanUrl = profilePhotoUrl.trim();
    if (cleanUrl && !cleanUrl.startsWith("https://")) {
      Alert.alert("URL inválida", "A URL da foto deve começar com https://");
      return;
    }

    setSaving(true);
    try {
      const body: Record<string, string> = { name: trimmed };
      if (cleanUrl) body.profilePhotoUrl = cleanUrl;

      const res = await fetch(`${getApiUrl()}/api/users/me`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({})) as { message?: string };
        throw new Error(err.message ?? "Erro ao salvar");
      }

      const updated = await res.json() as { name?: string; profilePhotoUrl?: string | null };
      await updateUser({ name: updated.name, profilePhotoUrl: updated.profilePhotoUrl ?? null });

      Alert.alert("Perfil atualizado!", "Suas informações foram salvas.", [
        { text: "OK", onPress: () => router.back() },
      ]);
    } catch {
      Alert.alert("Erro", "Não foi possível salvar o perfil. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: paddingTop + 16, borderBottomColor: colors.border }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Feather name="arrow-left" size={22} color={colors.foreground} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>Editar Perfil</Text>
        <TouchableOpacity
          style={[styles.saveBtn, { backgroundColor: colors.primary, opacity: saving ? 0.6 : 1 }]}
          onPress={handleSave}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Text style={styles.saveBtnText}>Salvar</Text>
          )}
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 40 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Avatar placeholder */}
        <View style={styles.avatarSection}>
          <View style={[styles.avatar, { backgroundColor: colors.secondary }]}>
            <Feather name="user" size={44} color={colors.mutedForeground} />
          </View>
          <Text style={[styles.avatarHint, { color: colors.mutedForeground }]}>
            Cole a URL da foto abaixo
          </Text>
        </View>

        {/* Form */}
        <View style={styles.form}>
          <View style={[styles.fieldGroup, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {/* Name */}
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.mutedForeground }]}>Nome</Text>
              <TextInput
                style={[styles.input, { color: colors.foreground }]}
                value={name}
                onChangeText={setName}
                placeholder="Seu nome completo"
                placeholderTextColor={colors.mutedForeground}
                maxLength={120}
                autoCapitalize="words"
                returnKeyType="next"
              />
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            {/* Photo URL */}
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.mutedForeground }]}>URL da foto de perfil</Text>
              <TextInput
                style={[styles.input, { color: colors.foreground }]}
                value={profilePhotoUrl}
                onChangeText={setProfilePhotoUrl}
                placeholder="https://..."
                placeholderTextColor={colors.mutedForeground}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                returnKeyType="done"
              />
            </View>
          </View>

          {/* Info */}
          <View style={[styles.infoCard, { backgroundColor: `${colors.primary}15`, borderColor: `${colors.primary}30` }]}>
            <Feather name="info" size={14} color={colors.primary} />
            <Text style={[styles.infoText, { color: colors.primary }]}>
              Upload de foto via câmera será disponibilizado em breve.
            </Text>
          </View>

          {/* Read-only fields */}
          <View style={[styles.fieldGroup, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.mutedForeground }]}>Telefone</Text>
              <Text style={[styles.readOnly, { color: colors.mutedForeground }]}>{user?.phone}</Text>
            </View>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.mutedForeground }]}>CPF</Text>
              <Text style={[styles.readOnly, { color: colors.mutedForeground }]}>
                {user?.cpf ? `***.***.${user.cpf.slice(6, 9)}-**` : "---"}
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>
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
  headerTitle: { flex: 1, fontSize: 18, fontFamily: "Syne_700Bold" },
  saveBtn: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 10,
    minWidth: 72,
    alignItems: "center",
  },
  saveBtnText: { fontSize: 14, fontFamily: "DMSans_600SemiBold", color: "#fff" },
  content: { padding: 16, gap: 16 },
  avatarSection: { alignItems: "center", paddingVertical: 16, gap: 10 },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  avatarHint: { fontSize: 12, fontFamily: "DMSans_400Regular" },
  form: { gap: 12 },
  fieldGroup: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
  },
  field: { padding: 14, gap: 4 },
  divider: { height: 1, marginHorizontal: 14 },
  label: { fontSize: 11, fontFamily: "DMSans_500Medium", textTransform: "uppercase", letterSpacing: 0.5 },
  input: { fontSize: 15, fontFamily: "DMSans_400Regular", paddingVertical: 2 },
  readOnly: { fontSize: 15, fontFamily: "DMSans_400Regular" },
  infoCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  infoText: { flex: 1, fontSize: 12, fontFamily: "DMSans_400Regular", lineHeight: 18 },
});
