/**
 * Contexto global para disparar o toast de XP ganho.
 * Use: const { showXpToast } = useXpToast();
 *      showXpToast(50, "Venda concluída!");
 */
import React, { createContext, useContext, useRef, useState, useCallback } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";

interface XpToastState {
  visible: boolean;
  amount: number;
  label: string;
}

interface XpToastContextValue {
  showXpToast: (amount: number, label?: string) => void;
}

const XpToastContext = createContext<XpToastContextValue>({ showXpToast: () => {} });

export function useXpToast() {
  return useContext(XpToastContext);
}

export function XpToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<XpToastState>({ visible: false, amount: 0, label: "" });
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(40)).current;
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showXpToast = useCallback((amount: number, label = "XP ganho!") => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);

    setToast({ visible: true, amount, label });

    // Entrada: sobe e aparece
    Animated.parallel([
      Animated.spring(translateY, { toValue: 0, useNativeDriver: true, tension: 80, friction: 8 }),
      Animated.timing(opacity, { toValue: 1, duration: 250, useNativeDriver: true }),
    ]).start();

    // Saída após 2.5s
    timeoutRef.current = setTimeout(() => {
      Animated.parallel([
        Animated.timing(translateY, { toValue: -30, duration: 300, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0, duration: 300, useNativeDriver: true }),
      ]).start(() => {
        setToast(t => ({ ...t, visible: false }));
        translateY.setValue(40);
      });
    }, 2500);
  }, [opacity, translateY]);

  return (
    <XpToastContext.Provider value={{ showXpToast }}>
      {children}
      {toast.visible && (
        <Animated.View
          style={[styles.toast, { opacity, transform: [{ translateY }] }]}
          pointerEvents="none"
        >
          <Text style={styles.emoji}>⚡</Text>
          <View>
            <Text style={styles.amount}>+{toast.amount} XP</Text>
            <Text style={styles.label}>{toast.label}</Text>
          </View>
        </Animated.View>
      )}
    </XpToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: "absolute",
    bottom: 100,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#1a1a2e",
    borderRadius: 20,
    paddingHorizontal: 20,
    paddingVertical: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
    zIndex: 9999,
    borderWidth: 1,
    borderColor: "#8B5CF680",
  },
  emoji: { fontSize: 22 },
  amount: { fontSize: 16, fontFamily: "Syne_700Bold", color: "#8B5CF6" },
  label: { fontSize: 11, fontFamily: "DMSans_400Regular", color: "#ffffff99" },
});
