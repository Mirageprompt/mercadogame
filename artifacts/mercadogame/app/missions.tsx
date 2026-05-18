import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Platform,
  RefreshControl,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/contexts/AuthContext";
import { getApiUrl } from "@/lib/api-url";

interface Mission {
  id: number;
  type: string;
  title: string;
  description: string;
  xpReward: number;
  requirementCount: number;
  progress: number;
  completed: boolean;
  completedAt: string | null;
}

interface MissionsResponse {
  missions: Mission[];
  weekResetAt: string;
}

interface CheckinResponse {
  streak: number;
  checkedInToday: boolean;
  xpGranted: number;
}

const MISSION_ICONS: Record<string, "repeat" | "star" | "shopping-bag" | "message-circle" | "calendar" | "eye"> = {
  complete_negotiation: "repeat",
  give_review: "star",
  create_listing: "shopping-bag",
  send_message: "message-circle",
  daily_login: "calendar",
  view_listing: "eye",
};

const STREAK_MILESTONES = [3, 7, 14, 30, 60, 100];

function getStreakLabel(streak: number): string {
  if (streak >= 100) return "Lendário 🏆";
  if (streak >= 60) return "Mestre 💎";
  if (streak >= 30) return "Veterano 🥇";
  if (streak >= 14) return "Dedicado 🥈";
  if (streak >= 7) return "Consistente 🥉";
  if (streak >= 3) return "Iniciante 🔥";
  return "Começando";
}

function getNextMilestone(streak: number): number {
  return STREAK_MILESTONES.find((m) => m > streak) ?? 100;
}

function StreakCard({ streak, checkinDone }: { streak: number; checkinDone: boolean }) {
  const colors = useColors();
  const nextMilestone = getNextMilestone(streak);
  const progress = streak / nextMilestone;

  const days = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  const today = new Date().getDay();

  return (
    <View style={[styles.streakCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.streakHeader}>
        <View>
          <Text style={[styles.streakTitle, { color: colors.foreground }]}>Streak de Login</Text>
          <Text style={[styles.streakLabel, { color: colors.mutedForeground }]}>{getStreakLabel(streak)}</Text>
        </View>
        <View style={styles.streakBadge}>
          <Text style={styles.streakFire}>🔥</Text>
          <Text style={[styles.streakCount, { color: colors.accent }]}>{streak}</Text>
          <Text style={[styles.streakDaysLabel, { color: colors.mutedForeground }]}>dias</Text>
        </View>
      </View>

      {/* Week dots */}
      <View style={styles.weekRow}>
        {days.map((day, i) => {
          const isToday = i === today;
          const isPast = i < today;
          const isActive = isPast || (isToday && checkinDone);
          return (
            <View key={day} style={styles.dayCol}>
              <View style={[
                styles.dayDot,
                {
                  backgroundColor: isActive
                    ? colors.accent
                    : isToday
                      ? `${colors.accent}40`
                      : colors.secondary,
                  borderWidth: isToday ? 2 : 0,
                  borderColor: colors.accent,
                },
              ]}>
                {isActive && <Feather name="check" size={10} color="#fff" />}
              </View>
              <Text style={[styles.dayLabel, { color: isToday ? colors.accent : colors.mutedForeground }]}>
                {day}
              </Text>
            </View>
          );
        })}
      </View>

      {/* Progress to next milestone */}
      <View style={styles.milestoneRow}>
        <Text style={[styles.milestoneLabel, { color: colors.mutedForeground }]}>
          Próximo marco: {nextMilestone} dias
        </Text>
        <Text style={[styles.milestoneValue, { color: colors.accent }]}>
          {streak}/{nextMilestone}
        </Text>
      </View>
      <View style={[styles.progressBar, { backgroundColor: colors.secondary }]}>
        <View style={[styles.progressFill, { width: `${Math.min(progress * 100, 100)}%`, backgroundColor: colors.accent }]} />
      </View>

      {/* Milestone XP badges */}
      <View style={styles.milestonesRow}>
        {[
          { days: 3, xp: 20 },
          { days: 7, xp: 50 },
          { days: 14, xp: 100 },
          { days: 30, xp: 200 },
        ].map((m) => (
          <View
            key={m.days}
            style={[
              styles.milestoneBadge,
              {
                backgroundColor: streak >= m.days ? `${colors.accent}20` : colors.secondary,
                borderColor: streak >= m.days ? `${colors.accent}60` : colors.border,
              },
            ]}
          >
            <Text style={[styles.milestoneDays, { color: streak >= m.days ? colors.accent : colors.mutedForeground }]}>
              {m.days}d
            </Text>
            <Text style={[styles.milestoneXp, { color: streak >= m.days ? colors.accent : colors.mutedForeground }]}>
              +{m.xp}XP
            </Text>
            {streak >= m.days && <Feather name="check-circle" size={10} color={colors.accent} />}
          </View>
        ))}
      </View>
    </View>
  );
}

function MissionCard({ mission }: { mission: Mission }) {
  const colors = useColors();
  const icon = MISSION_ICONS[mission.type] ?? "zap";
  const pct = Math.min(mission.progress / mission.requirementCount, 1);

  return (
    <View style={[
      styles.missionCard,
      {
        backgroundColor: colors.card,
        borderColor: mission.completed ? `${colors.success}60` : colors.border,
      },
    ]}>
      <View style={styles.missionRow}>
        <View style={[
          styles.missionIcon,
          { backgroundColor: mission.completed ? `${colors.success}20` : `${colors.primary}20` },
        ]}>
          <Feather
            name={icon}
            size={20}
            color={mission.completed ? colors.success : colors.primary}
          />
        </View>

        <View style={styles.missionInfo}>
          <View style={styles.missionTitleRow}>
            <Text style={[styles.missionTitle, { color: colors.foreground }]}>{mission.title}</Text>
            <View style={[styles.xpBadge, { backgroundColor: `${colors.accent}20` }]}>
              <Text style={[styles.xpBadgeText, { color: colors.accent }]}>+{mission.xpReward} XP</Text>
            </View>
          </View>
          <Text style={[styles.missionDesc, { color: colors.mutedForeground }]}>{mission.description}</Text>
        </View>
      </View>

      {/* Progress bar */}
      <View style={styles.progressSection}>
        <View style={[styles.progressBar, { backgroundColor: colors.secondary }]}>
          <View style={[
            styles.progressFill,
            {
              width: `${pct * 100}%`,
              backgroundColor: mission.completed ? colors.success : colors.primary,
            },
          ]} />
        </View>
        <Text style={[styles.progressText, { color: colors.mutedForeground }]}>
          {mission.completed
            ? "Concluída ✓"
            : `${mission.progress}/${mission.requirementCount}`}
        </Text>
      </View>
    </View>
  );
}

export default function MissionsScreen() {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const router = useRouter();
  const { user, token, updateUser } = useAuth();

  const [data, setData] = useState<MissionsResponse | null>(null);
  const [streak, setStreak] = useState(user?.loginStreak ?? 0);
  const [checkinDone, setCheckinDone] = useState(false);
  const [xpPopup, setXpPopup] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const paddingTop = insets.top + (Platform.OS === "web" ? 16 : 0);

  const doCheckin = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${getApiUrl()}/api/gamification/daily-checkin`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json() as CheckinResponse;
        setStreak(json.streak);
        setCheckinDone(true);
        if (json.xpGranted > 0) {
          setXpPopup(json.xpGranted);
          await updateUser({ loginStreak: json.streak });
          setTimeout(() => setXpPopup(0), 3000);
        }
      }
    } catch {
      // silencioso — nao e critico
    }
  }, [token, updateUser]);

  const fetchMissions = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${getApiUrl()}/api/gamification/missions`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json() as MissionsResponse;
        setData(json);
      }
    } catch {
      // silencioso
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token]);

  useEffect(() => {
    doCheckin();
    fetchMissions();
  }, [doCheckin, fetchMissions]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchMissions();
  }, [fetchMissions]);

  const resetAt = data?.weekResetAt
    ? new Date(data.weekResetAt).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "short" })
    : null;

  const completed = data?.missions.filter((m) => m.completed).length ?? 0;
  const total = data?.missions.length ?? 0;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: paddingTop + 16, borderBottomColor: colors.border }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Feather name="arrow-left" size={22} color={colors.foreground} />
        </TouchableOpacity>
        <View style={styles.headerText}>
          <Text style={[styles.headerTitle, { color: colors.foreground }]}>XP & Missões</Text>
          {resetAt && (
            <Text style={[styles.headerSub, { color: colors.mutedForeground }]}>Reset: {resetAt}</Text>
          )}
        </View>
        {total > 0 && (
          <View style={[styles.progressChip, { backgroundColor: `${colors.primary}20` }]}>
            <Text style={[styles.progressChipText, { color: colors.primary }]}>{completed}/{total}</Text>
          </View>
        )}
      </View>

      {/* XP milestone popup */}
      {xpPopup > 0 && (
        <View style={[styles.xpPopup, { backgroundColor: colors.accent }]}>
          <Text style={styles.xpPopupText}>🎉 +{xpPopup} XP — Marco de streak!</Text>
        </View>
      )}

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        {/* Streak */}
        <StreakCard streak={streak} checkinDone={checkinDone} />

        {/* Missions */}
        <View style={styles.missionsSection}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Missões Semanais</Text>
          <Text style={[styles.sectionSub, { color: colors.mutedForeground }]}>
            Complete missões para ganhar XP extra
          </Text>
        </View>

        {loading ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
        ) : total === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Feather name="zap" size={32} color={colors.border} />
            <Text style={[styles.emptyTitle, { color: colors.foreground }]}>Missões em breve</Text>
            <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
              As missões semanais serão liberadas em breve.
            </Text>
          </View>
        ) : (
          <View style={styles.missionsList}>
            {data!.missions.map((m) => (
              <MissionCard key={m.id} mission={m} />
            ))}
          </View>
        )}

        {/* XP tips */}
        <View style={[styles.tipsCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.tipsTitle, { color: colors.foreground }]}>💡 Como ganhar XP</Text>
          {[
            { label: "Conta verificada", xp: "+100 XP" },
            { label: "Negociação concluída", xp: "+50 XP" },
            { label: "Avaliação recebida", xp: "+20 XP" },
            { label: "Missão semanal", xp: "+40–150 XP" },
            { label: "Streak de 7 dias", xp: "+50 XP" },
            { label: "Streak de 30 dias", xp: "+200 XP" },
          ].map((tip, i, arr) => (
            <View key={tip.label}>
              {i > 0 && <View style={[styles.tipDivider, { backgroundColor: colors.border }]} />}
              <View style={styles.tipRow}>
                <Text style={[styles.tipLabel, { color: colors.mutedForeground }]}>{tip.label}</Text>
                <Text style={[styles.tipXp, { color: colors.accent }]}>{tip.xp}</Text>
              </View>
            </View>
          ))}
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
    gap: 10,
  },
  backBtn: { padding: 4 },
  headerText: { flex: 1, gap: 2 },
  headerTitle: { fontSize: 18, fontFamily: "Syne_700Bold" },
  headerSub: { fontSize: 11, fontFamily: "DMSans_400Regular" },
  progressChip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  progressChipText: { fontSize: 13, fontFamily: "Syne_700Bold" },
  xpPopup: {
    marginHorizontal: 16,
    marginTop: 8,
    borderRadius: 12,
    padding: 12,
    alignItems: "center",
  },
  xpPopupText: { fontSize: 14, fontFamily: "DMSans_600SemiBold", color: "#fff" },
  content: { padding: 16, gap: 16 },

  // Streak card
  streakCard: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 14 },
  streakHeader: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" },
  streakTitle: { fontSize: 16, fontFamily: "Syne_700Bold" },
  streakLabel: { fontSize: 12, fontFamily: "DMSans_400Regular", marginTop: 2 },
  streakBadge: { alignItems: "center", gap: 0 },
  streakFire: { fontSize: 24 },
  streakCount: { fontSize: 28, fontFamily: "Syne_700Bold", lineHeight: 30 },
  streakDaysLabel: { fontSize: 11, fontFamily: "DMSans_400Regular" },
  weekRow: { flexDirection: "row", justifyContent: "space-between" },
  dayCol: { alignItems: "center", gap: 4 },
  dayDot: {
    width: 28, height: 28, borderRadius: 14,
    justifyContent: "center", alignItems: "center",
  },
  dayLabel: { fontSize: 9, fontFamily: "DMSans_500Medium" },
  milestoneRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  milestoneLabel: { fontSize: 11, fontFamily: "DMSans_400Regular" },
  milestoneValue: { fontSize: 11, fontFamily: "Syne_700Bold" },
  progressBar: { height: 6, borderRadius: 3, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 3 },
  milestonesRow: { flexDirection: "row", gap: 6 },
  milestoneBadge: {
    flex: 1, alignItems: "center", paddingVertical: 6, borderRadius: 8, borderWidth: 1, gap: 2,
  },
  milestoneDays: { fontSize: 12, fontFamily: "Syne_700Bold" },
  milestoneXp: { fontSize: 9, fontFamily: "DMSans_400Regular" },

  // Missions
  missionsSection: { gap: 2 },
  sectionTitle: { fontSize: 16, fontFamily: "Syne_700Bold" },
  sectionSub: { fontSize: 12, fontFamily: "DMSans_400Regular" },
  missionsList: { gap: 10 },
  missionCard: { borderRadius: 14, borderWidth: 1, padding: 14, gap: 12 },
  missionRow: { flexDirection: "row", gap: 12 },
  missionIcon: {
    width: 44, height: 44, borderRadius: 12,
    justifyContent: "center", alignItems: "center",
    flexShrink: 0,
  },
  missionInfo: { flex: 1, gap: 4 },
  missionTitleRow: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  missionTitle: { fontSize: 14, fontFamily: "DMSans_600SemiBold", flex: 1 },
  xpBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  xpBadgeText: { fontSize: 11, fontFamily: "Syne_700Bold" },
  missionDesc: { fontSize: 12, fontFamily: "DMSans_400Regular", lineHeight: 17 },
  progressSection: { flexDirection: "row", alignItems: "center", gap: 8 },
  progressText: { fontSize: 11, fontFamily: "DMSans_500Medium", minWidth: 70, textAlign: "right" },

  // Tips
  tipsCard: { borderRadius: 14, borderWidth: 1, overflow: "hidden" },
  tipsTitle: { fontSize: 14, fontFamily: "Syne_700Bold", padding: 14, paddingBottom: 10 },
  tipRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 14, paddingVertical: 10 },
  tipDivider: { height: 1, marginHorizontal: 14 },
  tipLabel: { fontSize: 13, fontFamily: "DMSans_400Regular" },
  tipXp: { fontSize: 13, fontFamily: "Syne_700Bold" },

  // Empty
  emptyCard: { borderRadius: 14, borderWidth: 1, padding: 32, alignItems: "center", gap: 10 },
  emptyTitle: { fontSize: 16, fontFamily: "Syne_700Bold" },
  emptyText: { fontSize: 13, fontFamily: "DMSans_400Regular", textAlign: "center", lineHeight: 20 },
});
