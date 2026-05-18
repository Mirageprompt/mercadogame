import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Platform,
  Alert,
  ActivityIndicator,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/hooks/useColors";
import { useGetListing, useUpdateListing } from "@workspace/api-client-react";

const STATUS_OPTIONS = [
  { key: "active", label: "Ativo" },
  { key: "paused", label: "Pausado" },
];

export default function EditListingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [status, setStatus] = useState<"active" | "paused">("active");

  const { data: listing, isLoading } = useGetListing(id ?? "");
  const { mutate: updateListing, isPending: saving } = useUpdateListing();

  const paddingTop = insets.top + (Platform.OS === "web" ? 67 : 0);

  useEffect(() => {
    if (listing) {
      setTitle(listing.title ?? "");
      setDescription(listing.description ?? "");
      setPrice(String(listing.price ?? ""));
      setStatus((listing.status as "active" | "paused") ?? "active");
    }
  }, [listing]);

  function handleSave() {
    const cleanTitle = title.trim().slice(0, 100);
    const cleanDesc = description.trim().slice(0, 2000);
    const priceNum = Number(price.replace(/\D/g, ""));

    if (!cleanTitle || cleanTitle.length < 3) {
      Alert.alert("Atenção", "O título deve ter pelo menos 3 caracteres.");
      return;
    }
    if (!priceNum || priceNum <= 0) {
      Alert.alert("Atenção", "Informe um preço válido.");
      return;
    }

    updateListing(
      {
        id: id ?? "",
        data: {
          title: cleanTitle,
          description: cleanDesc,
          price: priceNum,
          status,
        },
      },
      {
        onSuccess: () => {
          Alert.alert("Salvo!", "Seu anúncio foi atualizado.", [
            { text: "OK", onPress: () => router.back() },
          ]);
        },
        onError: () => {
          Alert.alert("Erro", "Não foi possível salvar o anúncio. Tente novamente.");
        },
      },
    );
  }

  if (isLoading) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: paddingTop + 12, borderBottomColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.backBtn, { backgroundColor: colors.secondary }]}
          onPress={() => router.back()}
        >
          <Feather name="arrow-left" size={20} color={colors.foreground} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>Editar anúncio</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 120 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Status */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Status do anúncio</Text>
          <View style={styles.statusRow}>
            {STATUS_OPTIONS.map((opt) => (
              <TouchableOpacity
                key={opt.key}
                style={[
                  styles.statusBtn,
                  {
                    backgroundColor: status === opt.key ? colors.primary : colors.card,
                    borderColor: status === opt.key ? colors.primary : colors.border,
                    flex: 1,
                  },
                ]}
                onPress={() => setStatus(opt.key as "active" | "paused")}
              >
                <Feather
                  name={opt.key === "active" ? "check-circle" : "pause-circle"}
                  size={16}
                  color={status === opt.key ? colors.primaryForeground : colors.mutedForeground}
                />
                <Text style={[
                  styles.statusBtnText,
                  { color: status === opt.key ? colors.primaryForeground : colors.mutedForeground },
                ]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Title */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Título *</Text>
          <View style={[styles.inputWrapper, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <TextInput
              style={[styles.input, { color: colors.foreground }]}
              placeholder="Título do anúncio"
              placeholderTextColor={colors.mutedForeground}
              value={title}
              onChangeText={setTitle}
              maxLength={100}
            />
          </View>
        </View>

        {/* Price */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Preço (R$) *</Text>
          <View style={[styles.inputWrapper, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.currencySymbol, { color: colors.mutedForeground }]}>R$</Text>
            <TextInput
              style={[styles.input, { color: colors.foreground }]}
              placeholder="0"
              placeholderTextColor={colors.mutedForeground}
              value={price}
              onChangeText={setPrice}
              keyboardType="numeric"
            />
          </View>
        </View>

        {/* Description */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Descrição</Text>
          <View style={[styles.inputWrapper, styles.textAreaWrapper, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <TextInput
              style={[styles.input, styles.textArea, { color: colors.foreground }]}
              placeholder="Descreva o item com detalhes..."
              placeholderTextColor={colors.mutedForeground}
              value={description}
              onChangeText={setDescription}
              multiline
              maxLength={2000}
            />
          </View>
        </View>

        {/* Info: jogo e cidade não podem ser alterados */}
        <View style={[styles.infoBox, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
          <Feather name="info" size={14} color={colors.mutedForeground} />
          <Text style={[styles.infoText, { color: colors.mutedForeground }]}>
            Jogo e cidade não podem ser alterados após a criação do anúncio.
          </Text>
        </View>
      </ScrollView>

      {/* Bottom bar */}
      <View style={[styles.bottomBar, {
        backgroundColor: colors.background,
        borderTopColor: colors.border,
        paddingBottom: insets.bottom + (Platform.OS === "web" ? 16 : 12),
      }]}>
        <TouchableOpacity
          style={[styles.saveBtn, { backgroundColor: colors.primary, opacity: saving ? 0.7 : 1 }]}
          onPress={handleSave}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color={colors.primaryForeground} size="small" />
          ) : (
            <>
              <Feather name="save" size={18} color={colors.primaryForeground} />
              <Text style={[styles.saveBtnText, { color: colors.primaryForeground }]}>Salvar alterações</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, justifyContent: "center", alignItems: "center" },
  header: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: 16, paddingBottom: 12,
    borderBottomWidth: 1, gap: 12,
  },
  backBtn: { width: 40, height: 40, borderRadius: 12, justifyContent: "center", alignItems: "center" },
  headerTitle: { flex: 1, fontSize: 18, fontFamily: "DMSans_600SemiBold" },
  content: { padding: 20, gap: 24 },
  section: { gap: 10 },
  sectionTitle: { fontSize: 14, fontFamily: "DMSans_600SemiBold" },
  statusRow: { flexDirection: "row", gap: 10 },
  statusBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    paddingVertical: 12, borderRadius: 12, borderWidth: 1, gap: 6,
  },
  statusBtnText: { fontSize: 14, fontFamily: "DMSans_500Medium" },
  inputWrapper: {
    flexDirection: "row", alignItems: "center",
    borderWidth: 1, borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 14, gap: 8,
  },
  textAreaWrapper: { alignItems: "flex-start", paddingVertical: 12 },
  input: { flex: 1, fontSize: 15, fontFamily: "DMSans_400Regular" },
  textArea: { minHeight: 100, textAlignVertical: "top" },
  currencySymbol: { fontSize: 16, fontFamily: "DMSans_600SemiBold" },
  infoBox: {
    flexDirection: "row", gap: 8, alignItems: "flex-start",
    padding: 12, borderRadius: 12, borderWidth: 1,
  },
  infoText: { flex: 1, fontSize: 12, fontFamily: "DMSans_400Regular", lineHeight: 18 },
  bottomBar: {
    position: "absolute", bottom: 0, left: 0, right: 0,
    paddingHorizontal: 16, paddingTop: 12, borderTopWidth: 1,
  },
  saveBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    paddingVertical: 16, borderRadius: 14, gap: 8,
  },
  saveBtnText: { fontSize: 16, fontFamily: "DMSans_600SemiBold" },
});
