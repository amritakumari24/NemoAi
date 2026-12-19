import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput as NativeTextInput,
  View,
} from 'react-native';
import type {
  AiChatMessage,
  AiConversationSummary,
} from '@nemo/shared';
import nemoCharacter from '../../../../assets/nemo-ai-character.png';
import {
  AppCard,
  AppHeader,
  AppScreen,
  PrimaryButton,
  SecondaryButton,
  SectionHeader,
} from '../../../components/ui';
import { useAuth } from '../../../contexts/AuthContext';
import { useTheme } from '../../../theme/ThemeContext';
import { radii, spacing } from '../../../theme/tokens';
import { useVoiceTranscription } from '../../../hooks/useVoiceTranscription';
import { triggerSuccessHaptic } from '../../../utils/haptic-feedback';
import { NemoMascot } from '../../../components/mascot/NemoMascot';
import {
  apiErrorMessage,
  fetchAiConversation,
  fetchAiConversations,
  sendAiChatMessage,
} from '../../../services/api';

const suggestedQuestions = [
  'How much did I spend this month?',
  'Where does most of my money go?',
  'How much budget is left?',
];

export default function NemoAiScreen() {
  const { session } = useAuth();
  const { colors } = useTheme();
  const accessToken = session?.access_token ?? null;
  const userId = session?.user.id ?? null;
  const [conversations, setConversations] = useState<AiConversationSummary[]>([]);
  const [conversationsUserId, setConversationsUserId] = useState<string | null>(
    null,
  );
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [conversationTitle, setConversationTitle] = useState('New conversation');
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [isLoadingConversation, setIsLoadingConversation] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [failedMessage, setFailedMessage] = useState<string | null>(null);
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const applyVoiceDraft = useCallback((transcript: string) => {
    setDraft((current) =>
      current.trim() ? `${current.trim()} ${transcript}` : transcript,
    );
    setChatError(null);
  }, []);
  const {
    isListening,
    voiceError,
    startListening,
    stopListening,
  } = useVoiceTranscription(applyVoiceDraft);

  const visibleConversations = useMemo(
    () => (conversationsUserId === userId ? conversations : []),
    [conversations, conversationsUserId, userId],
  );

  useEffect(() => {
    if (!accessToken || !userId) {
      setConversations([]);
      setConversationsUserId(null);
      setMessages([]);
      setConversationId(null);
      setIsLoadingHistory(false);
      setHistoryError('Sign in again to use Nemo AI.');
      return;
    }

    let active = true;
    setIsLoadingHistory(true);
    setHistoryError(null);
    void fetchAiConversations(accessToken)
      .then(({ conversations: loaded }) => {
        if (active) {
          setConversations(loaded);
          setConversationsUserId(userId);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setHistoryError(apiErrorMessage(error));
        }
      })
      .finally(() => {
        if (active) {
          setIsLoadingHistory(false);
        }
      });

    return () => {
      active = false;
    };
  }, [accessToken, historyRefresh, userId]);

  const startNewConversation = useCallback(() => {
    setConversationId(null);
    setConversationTitle('New conversation');
    setMessages([]);
    setDraft('');
    setChatError(null);
    setFailedMessage(null);
  }, []);

  const openConversation = useCallback(
    async (conversation: AiConversationSummary) => {
      if (!accessToken) {
        setChatError('Sign in again to open this conversation.');
        return;
      }
      setConversationId(conversation.id);
      setConversationTitle(conversation.title);
      setMessages([]);
      setChatError(null);
      setFailedMessage(null);
      setIsLoadingConversation(true);
      try {
        const detail = await fetchAiConversation(accessToken, conversation.id);
        setMessages(detail.messages);
        setConversationTitle(detail.title);
      } catch (error) {
        setChatError(apiErrorMessage(error));
      } finally {
        setIsLoadingConversation(false);
      }
    },
    [accessToken],
  );

  const submitMessage = useCallback(
    async (message = draft) => {
      const trimmedMessage = message.trim();
      if (!accessToken || !trimmedMessage || isSending) {
        return;
      }
      setIsSending(true);
      setChatError(null);
      try {
        const result = await sendAiChatMessage(accessToken, {
          message: trimmedMessage,
          ...(conversationId ? { conversationId } : {}),
        });
        setConversationId(result.conversationId);
        setConversationTitle(result.title);
        setMessages((current) => [
          ...current,
          result.userMessage,
          result.assistantMessage,
        ]);
        setDraft('');
        setFailedMessage(null);
        setHistoryRefresh((value) => value + 1);
        triggerSuccessHaptic();
      } catch (error) {
        setChatError(apiErrorMessage(error));
        setFailedMessage(trimmedMessage);
      } finally {
        setIsSending(false);
      }
    },
    [accessToken, conversationId, draft, isSending],
  );

  const hasMessages = messages.length > 0;

  return (
    <AppScreen>
      <AppHeader
        eyebrow="YOUR COMPANION"
        title="Nemo AI"
        subtitle="A thoughtful space to make sense of your finances."
      />

      <AppCard layout="hero">
        <View style={styles.heroRow}>
          <Image
            accessibilityLabel="Nemo, your financial companion"
            source={nemoCharacter}
            style={styles.heroImage}
            resizeMode="contain"
          />
          <View style={styles.heroCopy}>
            <Text style={[styles.heroTitle, { color: colors.text }]}>
              Here to listen
            </Text>
            <Text style={[styles.heroDescription, { color: colors.secondaryText }]}>
              Ask about the financial activity you’ve recorded in Nemo.
            </Text>
          </View>
        </View>
      </AppCard>

      <AppCard>
        <SectionHeader
          title="Conversations"
          actionLabel="New chat"
          onAction={startNewConversation}
        />
        {isLoadingHistory ? (
          <ActivityIndicator color={colors.primary} />
        ) : historyError ? (
          <Text style={[styles.notice, { color: colors.danger }]}>
            {historyError}
          </Text>
        ) : visibleConversations.length ? (
          <View style={styles.conversationList}>
            {visibleConversations.map((conversation) => {
              const selected = conversation.id === conversationId;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  key={conversation.id}
                  onPress={() => void openConversation(conversation)}
                  style={[
                    styles.conversationButton,
                    {
                      backgroundColor: selected ? colors.subtle : colors.card,
                      borderColor: selected ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={[styles.conversationTitle, { color: colors.text }]}
                  >
                    {conversation.title}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <Text style={[styles.notice, { color: colors.secondaryText }]}>
            Your saved conversations will appear here.
          </Text>
        )}
      </AppCard>

      <AppCard>
        <SectionHeader title={conversationTitle} />
        {isListening ? (
          <View style={styles.listeningRow}>
            <NemoMascot expression="listening" size={40} />
            <Text
              accessibilityLiveRegion="polite"
              style={[styles.notice, { color: colors.primary }]}
            >
              Listening. Your transcript will stay in the draft until you tap Send.
            </Text>
          </View>
        ) : null}
        {isLoadingConversation ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator color={colors.primary} />
            <Text style={[styles.notice, { color: colors.secondaryText }]}>
              Opening your conversation…
            </Text>
          </View>
        ) : hasMessages ? (
          <View style={styles.messageList}>
            {messages.map((message) => {
              const isAssistant = message.role === 'assistant';
              return (
                <View
                  key={message.id}
                  style={[
                    styles.messageRow,
                    isAssistant ? styles.assistantRow : styles.userRow,
                  ]}
                >
                  {isAssistant ? (
                    <Image
                      accessibilityElementsHidden
                      source={nemoCharacter}
                      style={styles.messageAvatar}
                      resizeMode="contain"
                    />
                  ) : null}
                  <View
                    style={[
                      styles.messageBubble,
                      {
                        backgroundColor: isAssistant
                          ? colors.subtle
                          : colors.primary,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.messageText,
                        { color: isAssistant ? colors.text : colors.onPrimary },
                      ]}
                    >
                      {message.content}
                    </Text>
                    {message.toolNames?.length ? (
                      <Text
                        style={[
                          styles.toolNote,
                          {
                            color: isAssistant
                              ? colors.secondaryText
                              : colors.onPrimary,
                          },
                        ]}
                      >
                        Based on your saved Nemo data
                      </Text>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        ) : (
          <View style={styles.emptyChat}>
            <Text style={[styles.notice, { color: colors.secondaryText }]}>
              Nemo uses your saved records to answer. Try asking:
            </Text>
            {suggestedQuestions.map((question) => (
              <Pressable
                accessibilityRole="button"
                key={question}
                onPress={() => void submitMessage(question)}
                style={[
                  styles.suggestion,
                  { backgroundColor: colors.subtle, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.suggestionText, { color: colors.primary }]}>
                  {question}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        {isSending ? (
          <View style={styles.thinkingRow}>
            <Image
              accessibilityElementsHidden
              source={nemoCharacter}
              style={styles.messageAvatar}
              resizeMode="contain"
            />
            <NemoMascot expression="thinking" size={40} />
            <ActivityIndicator color={colors.primary} />
            <Text style={[styles.notice, { color: colors.secondaryText }]}>
              Nemo is thinking…
            </Text>
          </View>
        ) : null}
        {!isSending && messages.at(-1)?.role === 'assistant' ? (
          <View style={styles.listeningRow}>
            <NemoMascot expression="happy" size={34} />
            <Text style={[styles.notice, { color: colors.secondaryText }]}>
              Here to help with your recorded data.
            </Text>
          </View>
        ) : null}

        {chatError ? (
          <View style={styles.errorActions}>
            <Text
              accessibilityLiveRegion="polite"
              style={[styles.notice, { color: colors.danger }]}
            >
              {chatError}
            </Text>
            {failedMessage ? (
              <SecondaryButton
                label="Retry last message"
                onPress={() => void submitMessage(failedMessage)}
              />
            ) : null}
          </View>
        ) : null}

        <View
          style={[
            styles.composer,
            { borderColor: colors.border, backgroundColor: colors.input },
          ]}
        >
          <NativeTextInput
            accessibilityLabel="Message Nemo"
            editable={!isSending}
            maxLength={2000}
            multiline
            onChangeText={setDraft}
            placeholder="Ask Nemo a question…"
            placeholderTextColor={colors.secondaryText}
            style={[styles.input, { color: colors.text }]}
            value={draft}
          />
          <View style={styles.composerActions}>
            <SecondaryButton
              disabled={isSending}
              label={isListening ? 'Stop listening' : 'Speak a question'}
              onPress={() =>
                isListening ? stopListening() : void startListening()
              }
            />
            <PrimaryButton
              disabled={!draft.trim() || isLoadingConversation}
              label="Send"
              loading={isSending}
              onPress={() => void submitMessage()}
            />
          </View>
        </View>
        {voiceError ? (
          <Text
            accessibilityLiveRegion="polite"
            style={[styles.notice, { color: colors.danger }]}
          >
            {voiceError}
          </Text>
        ) : null}
        <Text style={[styles.voicePrivacy, { color: colors.secondaryText }]}>
          Your device’s speech service transcribes audio. It may process audio
          according to that service’s privacy policy; Nemo only uses the draft
          text and never sends it until you tap Send.
        </Text>
      </AppCard>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  heroImage: {
    width: 92,
    height: 92,
  },
  heroCopy: {
    flex: 1,
    gap: spacing.xs,
  },
  heroTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  heroDescription: {
    fontSize: 13,
    lineHeight: 19,
  },
  notice: {
    fontSize: 13,
    lineHeight: 19,
  },
  conversationList: {
    gap: spacing.sm,
  },
  conversationButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderWidth: 1,
    borderRadius: radii.md,
  },
  conversationTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  messageList: {
    gap: spacing.md,
  },
  messageRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  assistantRow: {
    justifyContent: 'flex-start',
  },
  userRow: {
    justifyContent: 'flex-end',
  },
  messageAvatar: {
    width: 34,
    height: 34,
  },
  messageBubble: {
    maxWidth: '84%',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radii.md,
  },
  messageText: {
    fontSize: 14,
    lineHeight: 21,
  },
  toolNote: {
    fontSize: 11,
    lineHeight: 15,
  },
  emptyChat: {
    gap: spacing.sm,
  },
  suggestion: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.pill,
  },
  suggestionText: {
    fontSize: 13,
    fontWeight: '600',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  thinkingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  errorActions: {
    gap: spacing.sm,
  },
  composer: {
    alignItems: 'flex-end',
    gap: spacing.sm,
    padding: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.md,
  },
  composerActions: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  listeningRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  voicePrivacy: {
    fontSize: 11,
    lineHeight: 16,
  },
  input: {
    width: '100%',
    maxHeight: 120,
    minHeight: 42,
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.sm,
    fontSize: 14,
    lineHeight: 20,
  },
});
