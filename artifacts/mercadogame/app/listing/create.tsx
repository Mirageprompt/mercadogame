import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Platform,
  Alert,
  Modal,
  Image,
  ActivityIndicator,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/hooks/useColors";
import { useXpToast } from "@/contexts/XpToastContext";
import { useCreateListing, useGetGames, useGetGameCities } from "@workspace/api-client-react";
import * as ImagePicker from "expo-image-picker";

type Category = "car" | "property" | "kk";

export default function CreateListingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useColors();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [category, setCategory] = useState<Category>("car");
  const [selectedGameId, setSelectedGameId] = useState<string>("");
  const [selectedCityId, setSelectedCityId] = useState<string>("");

  const [photos, setPhotos] = useState<string[]>([]);
  const [pickingPhoto, setPickingPhoto] = useState(false);
  const [upsellModal, setUpsellModal] = useState(false);
  const { showXpToast } = useXpToast();

  const { data: gamesData } = useGetGames();
  const gameIdNum = selectedGameId ? Number(selectedGameId) : 0;
  const { data: citiesData } = useGetGameCities(gameIdNum);
  const { mutate: createListing, isPending } = useCreateListing();

  const games = gamesData?.games ?? [];
  const cities = citiesData?.cities ?? [];

  const paddingTop = insets.top + (Platform.OS === "web" ? 67 : 0);

  async function handlePickPhoto() {
    if (photos.length >= 5) {
      Alert.alert("Limite atingido", "Você pode adicionar no máximo 5 fotos.");
      return;
    }

    setPickingPhoto(true);
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("Permissão necessária", "Permita o acesso à galeria para adicionar fotos.");
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.7,
        base64: true,
      });

      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        const mimeType = asset.mimeType ?? "image/jpeg";
        const dataUri = `data:${mimeType};base64,${asset.base64}`;
        setPhotos((prev) => [...prev, dataUri]);
      }
    } catch {
      Alert.alert("Erro", "Não foi possível selecionar a foto. Tente novamente.");
    } finally {
      setPickingPhoto(false);
    }
  }

  function handleRemovePhoto(index: number) {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  }

  function handleSubmit() {
    if (!title || !price || !selectedGameId) {
      Alert.alert("Atenção", "Preencha todos os campos obrigatórios");
      return;
    }

    if (cities.length > 0 && !selectedCityId) {
      Alert.alert("Atenção", "Selecione uma cidade para o anúncio.");
      return;
    }

    createListing(
      {
        data: {
          title,
          description,
          price: Number(price.replace(/\D/g, "")),
          category,
          gameId: Number(selectedGameId),
          cityId: selectedCityId ? Number(selectedCityId) : undefined,
          photoUrls: photos,
        },
      },
      {
        onSuccess: () => {
          showXpToast(100, "Anúncio publicado!");
          Alert.alert("Sucesso!", "Seu anúncio foi criado e está em análise.");
          router.back();
        },
        onError: (err: any) => {
          const code = err?.response?.data?.code ?? err?.code ?? "";
          if (code === "PLAN_LIMIT_EXCEEDED" || err?.response?.status === 403) {
            setUpsellModal(true);
          } else {
            Alert.alert("Erro", "Falha ao criar anúncio. Tente novamente.");
          }
        },
      },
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
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>Criar anúncio</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 120 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Category */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Categoria *</Text>
          <View style={styles.categoryRow}>
            {([
              { key: "car", label: "Carro", icon: "truck" },
              { key: "property", label: "Imóvel", icon: "home" },
              { key: "kk", label: "KK", icon: "dollar-sign" },
            ] as { key: Category; label: string; icon: string }[]).map((cat) => (
              <TouchableOpacity
                key={cat.key}
                style={[
                  styles.categoryBtn,
                  {
                    backgroundColor: category === cat.key ? colors.primary : colors.card,
                    borderColor: category === cat.key ? colors.primary : colors.border,
                    flex: 1,
                  },
                ]}
                onPress={() => setCategory(cat.key)}
              >
                <Feather
                  name={cat.icon as "truck"}
                  size={18}
                  color={category === cat.key ? colors.primaryForeground : colors.mutedForeground}
                />
                <Text style={[styles.categoryBtnText, { color: category === cat.key ? colors.primaryForeground : colors.mutedForeground }]}>
                  {cat.label}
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
              placeholder="Ex: Elegy RH8 – Stock completo"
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
              numberOfLines={4}
              maxLength={2000}
            />
          </View>
        </View>

        {/* Game */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Jogo *</Text>
          <View style={styles.optionList}>
            {games.map((game) => (
              <TouchableOpacity
                key={game.id}
                style={[
                  styles.optionBtn,
                  {
                    backgroundColor: String(selectedGameId) === String(game.id) ? `${colors.primary}20` : colors.card,
                    borderColor: String(selectedGameId) === String(game.id) ? colors.primary : colors.border,
                  },
                ]}
                onPress={() => { setSelectedGameId(String(game.id)); setSelectedCityId(""); }}
              >
                <Text style={[styles.optionBtnText, { color: String(selectedGameId) === String(game.id) ? colors.primary : colors.foreground }]}>
                  {game.name}
                </Text>
                {String(selectedGameId) === String(game.id) && (
                  <Feather name="check" size={16} color={colors.primary} />
                )}
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Photos */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
            Fotos ({photos.length}/5)
          </Text>
          <View style={styles.photoRow}>
            {photos.map((uri, idx) => (
              <View key={idx} style={[styles.photoThumb, { borderColor: colors.border }]}>
                <Image source={{ uri }} style={styles.photoImg} resizeMode="cover" />
                <TouchableOpacity
                  style={[styles.photoRemove, { backgroundColor: colors.destructive ?? "#e53e3e" }]}
                  onPress={() => handleRemovePhoto(idx)}
                >
                  <Feather name="x" size={12} color="#fff" />
                </TouchableOpacity>
              </View>
            ))}
            {photos.length < 5 && (
              <TouchableOpacity
                style={[styles.photoAdd, { backgroundColor: colors.card, borderColor: colors.border }]}
                onPress={handlePickPhoto}
                disabled={pickingPhoto}
              >
                {pickingPhoto ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <>
                    <Feather name="camera" size={22} color={colors.mutedForeground} />
                    <Text style={[styles.photoAddText, { color: colors.mutedForeground }]}>
                      Adicionar
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* City */}
        {cities.length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Cidade</Text>
            <View style={styles.optionList}>
              {cities.map((city) => (
                <TouchableOpacity
                  key={city.id}
                  style={[
                    styles.optionBtn,
                    {
                      backgroundColor: String(selectedCityId) === String(city.id) ? `${colors.primary}20` : colors.card,
                      borderColor: String(selectedCityId) === String(city.id) ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() => setSelectedCityId(String(city.id))}
                >
                  <Text style={[styles.optionBtnText, { color: String(selectedCityId) === String(city.id) ? colors.primary : colors.foreground }]}>
                    {city.name}
                  </Text>
                  {String(selectedCityId) === String(city.id) && (
                    <Feather name="check" size={16} color={colors.primary} />
                  )}
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}
      </ScrollView>

      {/* Submit */}
      <View
        style={[
          styles.bottomBar,
          {
            backgroundColor: colors.background,
            borderTopColor: colors.border,
            paddingBottom: insets.bottom + (Platform.OS === "web" ? 16 : 12),
          },
        ]}
      >
        <TouchableOpacity
          style={[styles.submitBtn, { backgroundColor: colors.primary, opacity: isPending ? 0.7 : 1 }]}
          onPress={handleSubmit}
          disabled={isPending}
        >
          <Feather name="plus-circle" size={18} color={colors.primaryForeground} />
          <Text style={[styles.submitBtnText, { color: colors.primaryForeground }]}>
            {isPending ? "Criando anúncio..." : "Criar anúncio"}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Upsell modal — limite do plano */}
      <Modal visible={upsellModal} transparent animationType="fade">
        <View style={styles.upsellOverlay}>
          <View style={[styles.upsellBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.upsellIcon, { backgroundColor: `${colors.accent}22` }]}>
              <Feather name="zap" size={32} color={colors.accent} />
            </View>
            <Text style={[styles.upsellTitle, { color: colors.foreground }]}>
              Limite de anúncios atingido
            </Text>
            <Text style={[styles.upsellSub, { color: colors.mutedForeground }]}>
              No plano gratuito você pode ter até{"\n"}
              <Text style={{ color: colors.foreground, fontFamily: "DMSans_600SemiBold" }}>3 anúncios ativos</Text> ao mesmo tempo.{"\n"}
              Faça upgrade para o Premium e anuncie sem limites!
            </Text>

            <View style={[styles.upsellBenefits, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
              {[
                "Anúncios ilimitados",
                "Destaque automático por 7 dias",
                "Badge Premium no perfil",
                "Suporte prioritário",
              ].map((b) => (
                <View key={b} style={styles.upsellBenefit}>
                  <Feather name="check" size={14} color={colors.accent} />
                  <Text style={[styles.upsellBenefitText, { color: colors.foreground }]}>{b}</Text>
                </View>
              ))}
            </View>

            <TouchableOpacity
              style={[styles.upsellBtn, { backgroundColor: colors.accent }]}
              onPress={() => {
                setUpsellModal(false);
                router.push("/premium" as any);
              }}
            >
              <Feather name="zap" size={16} color="#fff" />
              <Text style={styles.upsellBtnText}>Ver planos Premium</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.upsellCancel}
              onPress={() => setUpsellModal(false)}
            >
              <Text style={[styles.upsellCancelText, { color: colors.mutedForeground }]}>Agora não</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  backBtn: { width: 40, height: 40, borderRadius: 12, justifyContent: "center", alignItems: "center" },
  headerTitle: { flex: 1, fontSize: 18, fontFamily: "DMSans_600SemiBold" },
  content: { padding: 20, gap: 24 },
  section: { gap: 10 },
  sectionTitle: { fontSize: 14, fontFamily: "DMSans_600SemiBold" },
  categoryRow: { flexDirection: "row", gap: 10 },
  categoryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
  },
  categoryBtnText: { fontSize: 14, fontFamily: "DMSans_500Medium" },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 8,
  },
  textAreaWrapper: { alignItems: "flex-start", paddingVertical: 12 },
  input: { flex: 1, fontSize: 15, fontFamily: "DMSans_400Regular" },
  textArea: { minHeight: 100, textAlignVertical: "top" },
  currencySymbol: { fontSize: 16, fontFamily: "DMSans_600SemiBold" },
  optionList: { gap: 8 },
  optionBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  optionBtnText: { fontSize: 14, fontFamily: "DMSans_500Medium" },
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  submitBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    borderRadius: 14,
    gap: 8,
  },
  submitBtnText: { fontSize: 16, fontFamily: "DMSans_600SemiBold" },
  upsellOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  upsellBox: {
    width: "100%",
    borderRadius: 24,
    borderWidth: 1,
    padding: 24,
    alignItems: "center",
    gap: 16,
  },
  upsellIcon: {
    width: 68,
    height: 68,
    borderRadius: 34,
    justifyContent: "center",
    alignItems: "center",
  },
  upsellTitle: { fontSize: 20, fontFamily: "Syne_700Bold", textAlign: "center" },
  upsellSub: { fontSize: 14, fontFamily: "DMSans_400Regular", textAlign: "center", lineHeight: 22 },
  upsellBenefits: {
    width: "100%",
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  upsellBenefit: { flexDirection: "row", alignItems: "center", gap: 10 },
  upsellBenefitText: { fontSize: 14, fontFamily: "DMSans_400Regular" },
  upsellBtn: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    borderRadius: 14,
    gap: 8,
  },
  upsellBtnText: { fontSize: 16, fontFamily: "DMSans_600SemiBold", color: "#fff" },
  upsellCancel: { paddingVertical: 4 },
  upsellCancelText: { fontSize: 14, fontFamily: "DMSans_400Regular" },
  photoRow: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  photoThumb: {
    width: 80,
    height: 80,
    borderRadius: 10,
    borderWidth: 1,
    overflow: "hidden",
    position: "relative",
  },
  photoImg: { width: "100%", height: "100%" },
  photoRemove: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  photoAdd: {
    width: 80,
    height: 80,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: "dashed",
    justifyContent: "center",
    alignItems: "center",
    gap: 4,
  },
  photoAddText: { fontSize: 10, fontFamily: "DMSans_500Medium" },
});
