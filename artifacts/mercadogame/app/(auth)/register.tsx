import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Alert,
  Platform,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/contexts/AuthContext";
import { getApiUrl } from "@/lib/api-url";

export default function RegisterScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const { login } = useAuth();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [cpf, setCpf] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [referralCode, setReferralCode] = useState("");
  const [loading, setLoading] = useState(false);

  function formatPhone(text: string): string {
    const digits = text.replace(/\D/g, "").slice(0, 11);
    if (digits.length <= 2) return digits;
    if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }

  function formatCpf(text: string): string {
    const digits = text.replace(/\D/g, "").slice(0, 11);
    if (digits.length <= 3) return digits;
    if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
    if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
  }

  async function handleRegister() {
    if (!name || !phone || !cpf || !password) {
      Alert.alert("Atenção", "Preencha todos os campos obrigatórios");
      return;
    }
    if (cpf.replace(/\D/g, "").length !== 11) {
      Alert.alert("Atenção", "CPF inválido");
      return;
    }
    if (password.length < 6) {
      Alert.alert("Atenção", "A senha deve ter pelo menos 6 caracteres");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(
        `${getApiUrl()}/api/auth/register`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            phone: phone.replace(/\D/g, ""),
            cpf: cpf.replace(/\D/g, ""),
            password,
            referralCode: referralCode || undefined,
          }),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        Alert.alert("Erro", data.message ?? "Falha no cadastro");
        return;
      }

      await login(data.token, data.user);
      router.replace("/(auth)/verify");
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
          paddingTop: insets.top + (Platform.OS === "web" ? 67 : 20),
          paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 40),
        },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <TouchableOpacity
          style={[styles.backBtn, { backgroundColor: colors.secondary }]}
          onPress={() => router.back()}
        >
          <Feather name="arrow-left" size={20} color={colors.foreground} />
        </TouchableOpacity>
      </View>

      <View style={styles.titleArea}>
        <Text style={[styles.title, { color: colors.foreground }]}>
          Criar conta
        </Text>
        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          Preencha os dados para se cadastrar
        </Text>
      </View>

      <View style={styles.form}>
        {[
          { label: "Nome do personagem", value: name, setter: setName, placeholder: "Seu nome no jogo", icon: "user" as const, keyboardType: "default" as const },
          { label: "Telefone *", value: phone, setter: (t: string) => setPhone(formatPhone(t)), placeholder: "(11) 99999-9999", icon: "phone" as const, keyboardType: "phone-pad" as const },
          { label: "CPF *", value: cpf, setter: (t: string) => setCpf(formatCpf(t)), placeholder: "000.000.000-00", icon: "credit-card" as const, keyboardType: "numeric" as const },
        ].map((field) => (
          <View key={field.label} style={styles.field}>
            <Text style={[styles.label, { color: colors.mutedForeground }]}>
              {field.label}
            </Text>
            <View style={[styles.inputWrapper, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Feather name={field.icon} size={18} color={colors.mutedForeground} />
              <TextInput
                style={[styles.input, { color: colors.foreground }]}
                placeholder={field.placeholder}
                placeholderTextColor={colors.mutedForeground}
                value={field.value}
                onChangeText={field.setter}
                keyboardType={field.keyboardType}
              />
            </View>
          </View>
        ))}

        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.mutedForeground }]}>Senha *</Text>
          <View style={[styles.inputWrapper, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Feather name="lock" size={18} color={colors.mutedForeground} />
            <TextInput
              style={[styles.input, { color: colors.foreground }]}
              placeholder="Mínimo 6 caracteres"
              placeholderTextColor={colors.mutedForeground}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
            />
            <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
              <Feather name={showPassword ? "eye-off" : "eye"} size={18} color={colors.mutedForeground} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.mutedForeground }]}>
            Código de indicação (opcional)
          </Text>
          <View style={[styles.inputWrapper, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Feather name="gift" size={18} color={colors.mutedForeground} />
            <TextInput
              style={[styles.input, { color: colors.foreground }]}
              placeholder="Código de quem te indicou"
              placeholderTextColor={colors.mutedForeground}
              value={referralCode}
              onChangeText={(t) => setReferralCode(t.toUpperCase())}
              autoCapitalize="characters"
            />
          </View>
        </View>

        <TouchableOpacity
          style={[styles.registerBtn, { backgroundColor: colors.primary, opacity: loading ? 0.7 : 1 }]}
          onPress={handleRegister}
          disabled={loading}
        >
          <Text style={[styles.registerBtnText, { color: colors.primaryForeground }]}>
            {loading ? "Criando conta..." : "Criar conta"}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.footer}>
        <Text style={[styles.footerText, { color: colors.mutedForeground }]}>
          Já tem conta?{" "}
        </Text>
        <TouchableOpacity onPress={() => router.push("/(auth)/login")}>
          <Text style={[styles.footerLink, { color: colors.primary }]}>Entrar</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 24, flexGrow: 1 },
  header: { marginBottom: 32 },
  backBtn: { width: 40, height: 40, borderRadius: 12, justifyContent: "center", alignItems: "center" },
  titleArea: { marginBottom: 32 },
  title: { fontSize: 28, fontFamily: "Syne_700Bold", marginBottom: 8 },
  subtitle: { fontSize: 15, fontFamily: "DMSans_400Regular" },
  form: { gap: 16 },
  field: { gap: 8 },
  label: { fontSize: 13, fontFamily: "DMSans_500Medium" },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 10,
  },
  input: { flex: 1, fontSize: 15, fontFamily: "DMSans_400Regular" },
  registerBtn: { paddingVertical: 16, borderRadius: 14, alignItems: "center", marginTop: 8 },
  registerBtnText: { fontSize: 16, fontFamily: "DMSans_600SemiBold" },
  footer: { flexDirection: "row", justifyContent: "center", marginTop: 32 },
  footerText: { fontSize: 14, fontFamily: "DMSans_400Regular" },
  footerLink: { fontSize: 14, fontFamily: "DMSans_600SemiBold" },
});
