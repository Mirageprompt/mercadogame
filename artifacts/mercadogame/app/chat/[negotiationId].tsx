import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
} from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Image,
  Alert,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/contexts/AuthContext";
import { getApiUrl } from "@/lib/api-url";
import {
  useGetNegotiationById,
  useSendChatMessage,
} from "@workspace/api-client-react";
import {
  subscribeToChatMessages,
  sendFirebaseMessage,
  setTypingStatus,
  subscribeToTypingStatus,
  subscribeToUserPresence,
  setMyPresence,
  clearUnread,
  incrementUnread,
  type FirebaseChatMessage,
} from "@/services/firebase";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatLastSeen(ts: number): string {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "agora há pouco";
  if (mins < 60) return `há ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `há ${hours}h`;
  return `há ${Math.floor(hours / 24)}d`;
}

// ─── Typing indicator ─────────────────────────────────────────────────────────

function TypingIndicator({ colors, name }: { colors: any; name: string }) {
  const [dot, setDot] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => setDot((d) => (d + 1) % 3), 400);
    return () => clearInterval(interval);
  }, []);

  return (
    <View style={[styles.typingBubble, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text style={[styles.typingName, { color: colors.mutedForeground }]}>
        {name} está digitando
      </Text>
      {[0, 1, 2].map((i) => (
        <View
          key={i}
          style={[
            styles.typingDot,
            {
              backgroundColor: colors.primary,
              opacity: dot === i ? 1 : 0.3,
              transform: [{ scale: dot === i ? 1.2 : 1 }],
            },
          ]}
        />
      ))}
    </View>
  );
}

// ─── Message bubble ───────────────────────────────────────────────────────────

function MessageBubble({
  message,
  isMe,
  colors,
}: {
  message: FirebaseChatMessage;
  isMe: boolean;
  colors: any;
}) {
  const time = message.createdAt
    ? new Date(message.createdAt).toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

  return (
    <View
      style={[
        styles.bubbleRow,
        isMe ? styles.bubbleRowMe : styles.bubbleRowThem,
      ]}
    >
      {!isMe && (
        <View style={[styles.avatarSmall, { backgroundColor: colors.secondary }]}>
          <Feather name="user" size={12} color={colors.mutedForeground} />
        </View>
      )}
      <View style={[styles.bubbleWrap, isMe ? { alignItems: "flex-end" } : { alignItems: "flex-start" }]}>
        {message.messageType === "image" && message.imageUrl ? (
          <View
            style={[
              styles.imageBubble,
              isMe
                ? { backgroundColor: colors.primary }
                : { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 },
            ]}
          >
            <Image
              source={{ uri: message.imageUrl }}
              style={styles.chatImage}
              resizeMode="cover"
            />
          </View>
        ) : (
          <View
            style={[
              styles.bubble,
              isMe
                ? { backgroundColor: colors.primary }
                : { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 },
            ]}
          >
            <Text
              style={[
                styles.bubbleText,
                { color: isMe ? colors.primaryForeground : colors.foreground },
              ]}
            >
              {message.content}
            </Text>
          </View>
        )}
        <Text style={[styles.timeText, { color: colors.mutedForeground }]}>
          {time}
        </Text>
      </View>
    </View>
  );
}

// ─── Main screen ──────────────────────────────────────────────────────────────

export default function ChatScreen() {
  const { negotiationId } = useLocalSearchParams<{ negotiationId: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const { user, token } = useAuth();

  const [messages, setMessages] = useState<FirebaseChatMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [someoneTyping, setSomeoneTyping] = useState(false);
  const [otherOnline, setOtherOnline] = useState(false);
  const [otherLastSeen, setOtherLastSeen] = useState<number | null>(null);
  const flatListRef = useRef<FlatList>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seenIds = useRef<Set<string>>(new Set());

  const { data: negotiation } = useGetNegotiationById(negotiationId ?? "", {
    query: { enabled: !!negotiationId } as any,
  });
  const { mutate: sendChatMessageApi } = useSendChatMessage();

  const isBuyer = negotiation?.buyerId === user?.id;
  const otherPerson = isBuyer ? negotiation?.seller : negotiation?.buyer;
  const otherUserId = isBuyer ? negotiation?.sellerId : negotiation?.buyerId;

  // ── Clear unread on open + set my presence + cleanup typing on leave ─────
  useEffect(() => {
    if (!user?.id || !negotiationId) return;

    clearUnread(user.id, negotiationId);
    setMyPresence(user.id, true);

    return () => {
      // Limpar typing status ao sair da tela (bug fix: ghost typing)
      setTypingStatus(negotiationId, user.id!, false);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      setMyPresence(user.id!, false);
    };
  }, [user?.id, negotiationId]);

  // ── Subscribe to other user's presence ───────────────────────────────────
  useEffect(() => {
    if (!otherUserId) return;
    const unsubscribe = subscribeToUserPresence(otherUserId, (online, lastSeen) => {
      setOtherOnline(online);
      setOtherLastSeen(lastSeen);
    });
    return unsubscribe;
  }, [otherUserId]);

  // ── Subscribe to Firebase messages ───────────────────────────────────────
  useEffect(() => {
    if (!negotiationId) return;

    const unsubscribe = subscribeToChatMessages(negotiationId, (msg) => {
      if (seenIds.current.has(msg.id)) return;
      seenIds.current.add(msg.id);
      setMessages((prev) => {
        // keep sorted by createdAt
        const next = [...prev, msg].sort((a, b) => a.createdAt - b.createdAt);
        return next;
      });
      // Scroll to end
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
    });

    return unsubscribe;
  }, [negotiationId]);

  // ── Subscribe to typing ───────────────────────────────────────────────────
  useEffect(() => {
    if (!negotiationId || !user?.id) return;

    const unsubscribe = subscribeToTypingStatus(
      negotiationId,
      user.id,
      setSomeoneTyping,
    );

    return unsubscribe;
  }, [negotiationId, user?.id]);

  // ── Handle typing indicator ───────────────────────────────────────────────
  const handleTextChange = useCallback(
    (text: string) => {
      setInputText(text);
      if (!user?.id || !negotiationId) return;

      setTypingStatus(negotiationId, user.id, true);

      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        setTypingStatus(negotiationId, user.id!, false);
      }, 2500);
    },
    [negotiationId, user?.id],
  );

  // ── Send text message ─────────────────────────────────────────────────────
  const handleSend = useCallback(async () => {
    const content = inputText.trim();
    if (!content || isSending || !negotiationId || !user) return;

    setInputText("");
    setIsSending(true);

    // Stop typing indicator
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    setTypingStatus(negotiationId, user.id, false);

    const msgData: Omit<FirebaseChatMessage, "id"> = {
      senderId: user.id,
      senderName: user.name,
      content,
      messageType: "text",
      createdAt: Date.now(),
    };

    try {
      // 1. Write to Firebase (real-time delivery)
      await sendFirebaseMessage(negotiationId, msgData);

      // 2. Persist to API (PostgreSQL)
      sendChatMessageApi({
        negotiationId,
        data: { content, messageType: "text" },
      });

      // 3. Increment unread for the other user
      if (otherUserId) {
        incrementUnread(otherUserId, negotiationId);
      }
    } catch (err) {
      Alert.alert("Erro", "Falha ao enviar mensagem.");
    } finally {
      setIsSending(false);
    }
  }, [inputText, isSending, negotiationId, user, otherUserId, sendChatMessageApi]);

  // ── Send image ────────────────────────────────────────────────────────────
  const handlePickImage = useCallback(async () => {
    if (!negotiationId || !user) return;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
    });

    if (result.canceled || !result.assets[0]) return;
    const uri = result.assets[0].uri;

    setIsUploading(true);
    try {
      // Upload to Cloudinary via API
      const formData = new FormData();
      formData.append("file", {
        uri,
        type: "image/jpeg",
        name: "chat-image.jpg",
      } as any);

      const res = await fetch(`${getApiUrl()}/api/upload/image`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token ?? ""}` },
        body: formData,
      });

      let imageUrl = uri; // fallback to local URI if upload fails
      if (res.ok) {
        const data = (await res.json()) as { url: string };
        imageUrl = data.url;
      }

      const msgData: Omit<FirebaseChatMessage, "id"> = {
        senderId: user.id,
        senderName: user.name,
        content: "📷 Imagem",
        messageType: "image",
        imageUrl,
        createdAt: Date.now(),
      };

      await sendFirebaseMessage(negotiationId, msgData);
      sendChatMessageApi({
        negotiationId,
        data: { content: "📷 Imagem", messageType: "image", imageUrl },
      });

      if (otherUserId) incrementUnread(otherUserId, negotiationId);
    } catch {
      Alert.alert("Erro", "Falha ao enviar imagem.");
    } finally {
      setIsUploading(false);
    }
  }, [negotiationId, user, token, otherUserId, sendChatMessageApi]);

  // ─── Render ───────────────────────────────────────────────────────────────

  const paddingTop = insets.top + (Platform.OS === "web" ? 67 : 0);

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={0}
    >
      {/* ─── Header ─── */}
      <View
        style={[
          styles.header,
          {
            paddingTop: paddingTop + 12,
            backgroundColor: colors.background,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <TouchableOpacity
          style={[styles.backBtn, { backgroundColor: colors.secondary }]}
          onPress={() => router.back()}
        >
          <Feather name="arrow-left" size={20} color={colors.foreground} />
        </TouchableOpacity>

        <View style={[styles.headerAvatar, { backgroundColor: colors.secondary }]}>
          <Feather name="user" size={18} color={colors.mutedForeground} />
        </View>

        <View style={styles.headerInfo}>
          <Text style={[styles.headerName, { color: colors.foreground }]}>
            {otherPerson?.name ?? (isBuyer ? "Vendedor" : "Comprador")}
          </Text>
          <View style={styles.presenceRow}>
            <View style={[styles.presenceDot, { backgroundColor: otherOnline ? "#10B981" : colors.border }]} />
            <Text style={[styles.headerSub, { color: otherOnline ? "#10B981" : colors.mutedForeground }]}>
              {otherOnline
                ? "online agora"
                : otherLastSeen
                ? `visto ${formatLastSeen(otherLastSeen)}`
                : `Negociação #${(negotiationId ?? "").slice(0, 8).toUpperCase()}`}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.negotiationBtn, { backgroundColor: colors.secondary }]}
          onPress={() => router.push(`/negotiations/${negotiationId}` as any)}
        >
          <Feather name="file-text" size={16} color={colors.foreground} />
        </TouchableOpacity>
      </View>

      {/* ─── Messages ─── */}
      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[
          styles.messagesList,
          { paddingBottom: 8 },
        ]}
        onLayout={() => flatListRef.current?.scrollToEnd({ animated: false })}
        ListEmptyComponent={
          <View style={styles.emptyChat}>
            <Feather name="message-circle" size={40} color={colors.muted} />
            <Text style={[styles.emptyChatText, { color: colors.mutedForeground }]}>
              Nenhuma mensagem ainda.{"\n"}Diga olá! 👋
            </Text>
          </View>
        }
        ListFooterComponent={
          someoneTyping ? (
            <View style={styles.typingRow}>
              <View style={[styles.avatarSmall, { backgroundColor: colors.secondary }]}>
                <Feather name="user" size={12} color={colors.mutedForeground} />
              </View>
              <TypingIndicator
                colors={colors}
                name={otherPerson?.name?.split(" ")[0] ?? (isBuyer ? "Vendedor" : "Comprador")}
              />
            </View>
          ) : null
        }
        renderItem={({ item }) => (
          <MessageBubble
            message={item}
            isMe={item.senderId === user?.id}
            colors={colors}
          />
        )}
      />

      {/* ─── Input bar ─── */}
      <View
        style={[
          styles.inputBar,
          {
            backgroundColor: colors.background,
            borderTopColor: colors.border,
            paddingBottom: insets.bottom + 8,
          },
        ]}
      >
        <TouchableOpacity
          style={[styles.imageBtn, { backgroundColor: colors.secondary }]}
          onPress={handlePickImage}
          disabled={isUploading}
        >
          {isUploading ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : (
            <Feather name="image" size={20} color={colors.mutedForeground} />
          )}
        </TouchableOpacity>

        <TextInput
          style={[
            styles.input,
            {
              backgroundColor: colors.secondary,
              color: colors.foreground,
              borderColor: colors.border,
            },
          ]}
          placeholder="Mensagem..."
          placeholderTextColor={colors.mutedForeground}
          value={inputText}
          onChangeText={handleTextChange}
          multiline
          maxLength={1000}
          returnKeyType="default"
        />

        <TouchableOpacity
          style={[
            styles.sendBtn,
            {
              backgroundColor:
                inputText.trim().length > 0 ? colors.primary : colors.secondary,
            },
          ]}
          onPress={handleSend}
          disabled={isSending || inputText.trim().length === 0}
        >
          {isSending ? (
            <ActivityIndicator size="small" color={colors.primaryForeground} />
          ) : (
            <Feather
              name="send"
              size={18}
              color={
                inputText.trim().length > 0
                  ? colors.primaryForeground
                  : colors.mutedForeground
              }
            />
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1 },

  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    gap: 10,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  headerAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: "center",
    alignItems: "center",
  },
  headerInfo: { flex: 1 },
  headerName: { fontSize: 15, fontFamily: "DMSans_600SemiBold" },
  headerSub: { fontSize: 11, fontFamily: "DMSans_400Regular" },
  presenceRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 },
  presenceDot: { width: 7, height: 7, borderRadius: 4 },
  negotiationBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },

  messagesList: {
    paddingHorizontal: 12,
    paddingTop: 12,
    gap: 4,
    flexGrow: 1,
  },

  bubbleRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 6,
    marginVertical: 2,
  },
  bubbleRowMe: { justifyContent: "flex-end" },
  bubbleRowThem: { justifyContent: "flex-start" },

  avatarSmall: {
    width: 26,
    height: 26,
    borderRadius: 13,
    justifyContent: "center",
    alignItems: "center",
    flexShrink: 0,
  },

  bubbleWrap: { maxWidth: "75%", gap: 2 },

  bubble: {
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  bubbleText: { fontSize: 14, fontFamily: "DMSans_400Regular", lineHeight: 20 },

  imageBubble: {
    borderRadius: 16,
    overflow: "hidden",
  },
  chatImage: { width: 200, height: 160 },

  timeText: {
    fontSize: 10,
    fontFamily: "DMSans_400Regular",
    marginHorizontal: 4,
  },

  typingRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 6,
    paddingHorizontal: 12,
    paddingTop: 4,
  },
  typingBubble: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
  },
  typingName: { fontSize: 12, fontFamily: "DMSans_400Regular", marginRight: 2 },
  typingDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },

  emptyChat: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 80,
    gap: 12,
  },
  emptyChatText: {
    fontSize: 14,
    fontFamily: "DMSans_400Regular",
    textAlign: "center",
    lineHeight: 22,
  },

  inputBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    paddingHorizontal: 12,
    paddingTop: 8,
    borderTopWidth: 1,
    gap: 8,
  },
  imageBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    flexShrink: 0,
  },
  input: {
    flex: 1,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    fontFamily: "DMSans_400Regular",
    maxHeight: 120,
    lineHeight: 20,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    flexShrink: 0,
  },
});
