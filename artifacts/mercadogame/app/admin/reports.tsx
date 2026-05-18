import React from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Platform,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/hooks/useColors";
import { useGetAdminStats } from "@workspace/api-client-react";

export default function AdminReportsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const paddingTop = insets.top + (Platform.OS === "web" ? 67 : 0);

  const { data: stats, isLoading } = useGetAdminStats();

  const statCards = [
    { label: "Total de usuários", value: stats?.totalUsers ?? 0, icon: "users", color: colors.primary, format: "number" },
    { label: "Usuários Premium", value: stats?.premiumUsers ?? 0, icon: "zap", color: colors.accent, format: "number" },
    { label: "Negociações hoje", value: stats?.todayNegotiations ?? 0, icon: "repeat", color: colors.info, format: "number" },
    { label: "Volume hoje", value: stats?.todayVolume ?? 0, icon: "dollar-sign", color: "#22C55E", format: "currency" },
    { label: "Disputas abertas", value: stats?.openDisputes ?? 0, icon: "alert-triangle", color: colors.destructive, format: "number" },
    { label: "Verificações pendentes", value: stats?.pendingVerifications ?? 0, icon: "clock", color: "#F59E0B", format: "number" },
    { label: "Receita total", value: stats?.totalRevenue ?? 0, icon: "trending-up", color: "#22C55E", format: "currency" },
  ];

  const formatValue = (value: number, format: string) => {
    if (format === "currency") {
      return `R$ ${value.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;
    }
    return value.toLocaleString("pt-BR");
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: paddingTop + 12, borderBottomColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.backBtn, { backgroundColor: colors.secondary }]}
          onPress={() => router.back()}
        >
          <Feather name="arrow-left" size={20} color={colors.foreground} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>Relatórios</Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}>

        {/* Info banner */}
        <View style={[styles.infoBanner, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
          <Feather name="bar-chart-2" size={16} color={colors.primary} />
          <Text style={[styles.infoText, { color: colors.mutedForeground }]}>
            O dashboard financeiro completo com MRR, exportação CSV/PDF e métricas detalhadas estará disponível na Task #8 (Monetização).
          </Text>
        </View>

        {/* Stats grid */}
        {isLoading ? (
          <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 20 }} />
        ) : (
          <>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Métricas Gerais</Text>
            <View style={styles.statsGrid}>
              {statCards.map((card) => (
                <View
                  key={card.label}
                  style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}
                >
                  <View style={[styles.statIcon, { backgroundColor: card.color + "22" }]}>
                    <Feather name={card.icon as "users"} size={20} color={card.color} />
                  </View>
                  <Text style={[styles.statValue, { color: colors.foreground }]}>
                    {formatValue(card.value, card.format)}
                  </Text>
                  <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>{card.label}</Text>
                </View>
              ))}
            </View>
          </>
        )}

        {/* Export section */}
        <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Exportar Dados</Text>
        <View style={[styles.exportCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {[
            { icon: "file-text", label: "Exportar usuários (CSV)", sub: "Nome, CPF, status, XP, badges" },
            { icon: "file-text", label: "Exportar negociações (CSV)", sub: "ID, valor, status, partes, data" },
            { icon: "file-text", label: "Exportar disputas (CSV)", sub: "ID, motivo, resolução, admin" },
          ].map((item, i, arr) => (
            <TouchableOpacity
              key={item.label}
              style={[
                styles.exportRow,
                { borderBottomWidth: i < arr.length - 1 ? 1 : 0, borderBottomColor: colors.border },
              ]}
              onPress={() => Alert.alert("Em breve", "Exportação de relatórios estará disponível na Task #9 completa.")}
            >
              <View style={[styles.exportIcon, { backgroundColor: colors.secondary }]}>
                <Feather name={item.icon as "file-text"} size={16} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.exportLabel, { color: colors.foreground }]}>{item.label}</Text>
                <Text style={[styles.exportSub, { color: colors.mutedForeground }]}>{item.sub}</Text>
              </View>
              <Feather name="download" size={16} color={colors.mutedForeground} />
            </TouchableOpacity>
          ))}
        </View>

        {/* Coming soon */}
        <View style={[styles.comingSoonCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Feather name="clock" size={24} color={colors.mutedForeground} />
          <Text style={[styles.comingSoonTitle, { color: colors.foreground }]}>Dashboard Financeiro Completo</Text>
          <Text style={[styles.comingSoonText, { color: colors.mutedForeground }]}>
            MRR, receita por fonte (taxas, assinaturas, destaques), churn rate, top negociadores e muito mais. Disponível na Task #8.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: 16, paddingBottom: 12,
    borderBottomWidth: 1, gap: 12,
  },
  backBtn: { width: 40, height: 40, borderRadius: 12, justifyContent: "center", alignItems: "center" },
  headerTitle: { flex: 1, fontSize: 18, fontFamily: "DMSans_600SemiBold" },
  infoBanner: {
    flexDirection: "row", gap: 10, padding: 14,
    borderRadius: 12, borderWidth: 1, alignItems: "flex-start",
  },
  infoText: { flex: 1, fontSize: 12, fontFamily: "DMSans_400Regular", lineHeight: 18 },
  sectionTitle: { fontSize: 16, fontFamily: "DMSans_600SemiBold" },
  statsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  statCard: {
    width: "47%", borderRadius: 14, borderWidth: 1,
    padding: 14, gap: 6, alignItems: "flex-start",
  },
  statIcon: { width: 36, height: 36, borderRadius: 10, justifyContent: "center", alignItems: "center" },
  statValue: { fontSize: 20, fontFamily: "Syne_700Bold" },
  statLabel: { fontSize: 11, fontFamily: "DMSans_400Regular" },
  exportCard: { borderRadius: 16, borderWidth: 1, overflow: "hidden" },
  exportRow: {
    flexDirection: "row", alignItems: "center",
    gap: 12, padding: 14,
  },
  exportIcon: { width: 36, height: 36, borderRadius: 10, justifyContent: "center", alignItems: "center" },
  exportLabel: { fontSize: 14, fontFamily: "DMSans_500Medium" },
  exportSub: { fontSize: 12, fontFamily: "DMSans_400Regular", marginTop: 1 },
  comingSoonCard: {
    borderRadius: 16, borderWidth: 1,
    padding: 24, alignItems: "center", gap: 8,
  },
  comingSoonTitle: { fontSize: 15, fontFamily: "DMSans_600SemiBold", textAlign: "center" },
  comingSoonText: { fontSize: 13, fontFamily: "DMSans_400Regular", textAlign: "center", lineHeight: 18 },
});
