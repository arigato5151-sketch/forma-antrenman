import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { buildCoachSystemInstruction, buildUserDataSummary } from '@/ai/context';
import {
  createGeminiInteraction,
  testGeminiConnection,
  type GeminiHistoryTurn,
} from '@/ai/gemini';
import {
  buildProgramInterviewInstruction,
  buildProgramPromptFromAnswers,
  parseProgramInterviewTurn,
  PROGRAM_INTERVIEW_RESPONSE_FORMAT,
  PROGRAM_INTERVIEW_STEPS,
  summarizeProgramForRevision,
  type AiGeneratedProgram,
  type InterviewStepKey,
} from '@/ai/programBuilder';
import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_API_KEY_STUDIO_URL,
  readGeminiSettings,
  saveGeminiSettings,
  type GeminiModelOption,
} from '@/ai/settings';
import { useAuth } from '@/auth/provider';
import { callCloudAiCoach, fetchCloudAiQuota, type CloudAiQuota } from '@/cloud/sync';
import { AiProgramCard } from '@/components/AiProgramCard';
import { localizeExercise } from '@/data/localization';
import {
  clearCoachMessages,
  getCoachMessages,
  getExerciseById,
  saveCoachMessage,
} from '@/db/database';
import { useSQLiteContext } from '@/db/provider';
import { colors, radius } from '@/theme';

type CoachMode = 'chat' | 'program';

type ChatMessage = {
  id: string;
  role: 'user' | 'assistant' | 'error';
  text: string;
  retryText?: string;
  program?: AiGeneratedProgram;
  quickReplies?: string[];
  step?: { current: number; total: number };
};

const QUICK_PROMPTS = [
  'Son antrenmanlarımı değerlendir ve bu hafta için öneri ver.',
  'Ağırlık artışı (progressive overload) için ne zaman kilo artırmalıyım?',
  'Antrenman öncesi 5 dakikalık etkili ısınma rutini hazırla.',
] as const;

const GENERATE_NOW_PATTERN = /şimdi oluştur|simdi olustur|hemen hazırla|hemen hazirla|programı oluştur|programi olustur/i;

function persistCoachMessage(
  db: ReturnType<typeof useSQLiteContext>,
  targetMode: CoachMode,
  msg: ChatMessage,
) {
  const payload =
    msg.retryText !== undefined || msg.program || msg.quickReplies || msg.step
      ? {
          retryText: msg.retryText,
          program: msg.program,
          quickReplies: msg.quickReplies,
          step: msg.step,
        }
      : null;
  void saveCoachMessage(db, {
    id: msg.id,
    mode: targetMode,
    role: msg.role,
    text: msg.text,
    payload,
    createdAt: new Date().toISOString(),
  }).catch(() => {});
}

export default function CoachScreen() {
  const db = useSQLiteContext();
  const { cloudUser } = useAuth();
  const params = useLocalSearchParams<{ exerciseId?: string; prompt?: string; mode?: string }>();
  const listRef = useRef<ComponentRef<typeof FlatList<ChatMessage>>>(null);
  const abortRef = useRef<AbortController | null>(null);
  const historyRef = useRef<GeminiHistoryTurn[]>([]);
  const nextMessageIdRef = useRef(0);
  const lastScrollAtRef = useRef(0);
  const streamBufferRef = useRef('');
  const streamTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const interviewStepRef = useRef(0);
  const interviewAnswersRef = useRef<Partial<Record<InterviewStepKey, string>>>({});
  const currentProgramRef = useRef<AiGeneratedProgram | null>(null);

  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState(DEFAULT_GEMINI_MODEL);
  const [cachedModels, setCachedModels] = useState<GeminiModelOption[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [cloudQuota, setCloudQuota] = useState<CloudAiQuota | null>(null);
  const hasAiAccess = Boolean(apiKey || cloudUser);
  const usingCloudProxy = Boolean(!apiKey && cloudUser);

  const [setupKey, setSetupKey] = useState('');
  const [setupBusy, setSetupBusy] = useState(false);
  const [setupError, setSetupError] = useState('');

  const [mode, setMode] = useState<CoachMode>('chat');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [streamingStarted, setStreamingStarted] = useState(false);
  const [includeUserData, setIncludeUserData] = useState(true);

  const paramExerciseId = typeof params.exerciseId === 'string' && params.exerciseId ? params.exerciseId : null;
  const paramPrompt = typeof params.prompt === 'string' && params.prompt ? params.prompt : '';
  const paramMode = params.mode === 'program' ? 'program' : null;

  const [dismissedExerciseId, setDismissedExerciseId] = useState<string | null>(null);
  const [focusExerciseName, setFocusExerciseName] = useState<string | null>(null);
  const handledPromptRef = useRef<string>('');
  const handledModeStartRef = useRef<boolean>(false);
  const focusExerciseId = paramExerciseId && dismissedExerciseId !== paramExerciseId ? paramExerciseId : null;

  const makeMessageId = useCallback((prefix: string) => {
    nextMessageIdRef.current += 1;
    return `${prefix}-${Date.now().toString(36)}-${nextMessageIdRef.current}`;
  }, []);

  const persistMessage = useCallback(
    (targetMode: CoachMode, msg: ChatMessage) => {
      persistCoachMessage(db, targetMode, msg);
    },
    [db],
  );

  const clearStreamTimer = useCallback(() => {
    if (streamTimerRef.current !== null) {
      clearTimeout(streamTimerRef.current);
      streamTimerRef.current = null;
    }
  }, []);

  const scrollToBottom = useCallback((throttled = false) => {
    if (throttled) {
      const now = Date.now();
      if (now - lastScrollAtRef.current < 150) return;
      lastScrollAtRef.current = now;
    } else {
      lastScrollAtRef.current = Date.now();
    }
    setTimeout(() => {
      listRef.current?.scrollToEnd({ animated: true });
    }, 40);
  }, []);

  const loadMessagesForMode = useCallback(
    async (targetMode: CoachMode): Promise<ChatMessage[]> => {
      try {
        const rows = await getCoachMessages(db, targetMode);
        const restored: ChatMessage[] = rows.map((row) => {
          const payload = row.payload as Partial<ChatMessage> | null;
          return {
            id: row.id,
            role: row.role,
            text: row.text,
            ...(payload?.retryText !== undefined ? { retryText: payload.retryText } : {}),
            ...(payload?.program ? { program: payload.program } : {}),
            ...(Array.isArray(payload?.quickReplies) ? { quickReplies: payload.quickReplies } : {}),
            ...(payload?.step ? { step: payload.step } : {}),
          };
        });
        if (targetMode === 'chat') {
          historyRef.current = restored
            .filter((item): item is ChatMessage & { role: 'user' | 'assistant' } =>
              item.role === 'user' || item.role === 'assistant',
            )
            .slice(-10)
            .map((item) => ({
              role: item.role === 'user' ? 'user' : 'model',
              text: item.text,
            }));
        } else {
          const latestProg = [...restored].reverse().find((item) => item.program);
          currentProgramRef.current = latestProg?.program ?? null;
          const latestStep = [...restored].reverse().find((item) => item.step && !item.program);
          interviewStepRef.current = latestStep?.step ? Math.max(0, latestStep.step.current - 1) : 0;
        }
        return restored;
      } catch {
        return [];
      }
    },
    [db],
  );

  const refreshSettings = useCallback(async () => {
    const current = await readGeminiSettings(db);
    setApiKey(current.apiKey);
    setModel(current.model);
    setCachedModels(current.cachedModels);
    setLoaded(true);
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      void refreshSettings();
    }, [refreshSettings]),
  );

  useEffect(() => {
    if (!focusExerciseId) return;
    let active = true;
    void getExerciseById(db, focusExerciseId).then((raw) => {
      if (!active) return;
      setFocusExerciseName(raw ? localizeExercise(raw).name : null);
    });
    return () => {
      active = false;
    };
  }, [db, focusExerciseId]);

  useEffect(() => {
    const signature = `${paramExerciseId ?? ''}|${paramPrompt}`;
    if (!paramPrompt || handledPromptRef.current === signature) return;
    handledPromptRef.current = signature;
    const timer = setTimeout(() => {
      setMode('chat');
      setInput(paramPrompt);
    }, 0);
    return () => clearTimeout(timer);
  }, [paramExerciseId, paramPrompt]);

  useEffect(() => {
    if (!loaded || !hasAiAccess) return;
    let active = true;
    void loadMessagesForMode('chat').then((restored) => {
      if (active) setMessages(restored);
    });
    return () => {
      active = false;
    };
  }, [hasAiAccess, loadMessagesForMode, loaded]);

  useEffect(() => {
    if (!usingCloudProxy) return;
    let active = true;
    void fetchCloudAiQuota().then((quota) => {
      if (active && quota) setCloudQuota(quota);
    });
    return () => {
      active = false;
    };
  }, [usingCloudProxy]);

  useEffect(() => {
    return () => {
      clearStreamTimer();
      abortRef.current?.abort();
    };
  }, [clearStreamTimer]);

  const syncResolvedModel = useCallback(
    async (resolvedModel: string, activeKey: string) => {
      if (!resolvedModel || resolvedModel === model) return;
      setModel(resolvedModel);
      await saveGeminiSettings(db, { apiKey: activeKey, model: resolvedModel }).catch(() => {});
    },
    [db, model],
  );

  const generateOrReviseProgram = useCallback(
    async (
      userRequestText: string,
      options: {
        showUserBubble: boolean;
        isRevision: boolean;
        overrideKey?: string;
        overrideModel?: string;
      },
    ) => {
      const activeKey = options.overrideKey ?? apiKey;
      const activeModel = options.overrideModel ?? model;
      const useCloud = !activeKey && Boolean(cloudUser);
      if (!activeKey && !useCloud) return;

      if (options.showUserBubble && userRequestText.trim()) {
        const userMsg: ChatMessage = { id: makeMessageId('u'), role: 'user', text: userRequestText };
        setMessages((prev) => [...prev, userMsg]);
        persistMessage('program', userMsg);
      }
      setInput('');
      setSending(true);
      setStreamingStarted(false);
      scrollToBottom();

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const userContext = includeUserData ? await buildUserDataSummary(db) : undefined;
        const equipmentHint = interviewAnswersRef.current.equipment;
        const systemInstruction = buildProgramInterviewInstruction({
          userContextSummary: userContext,
          includeCatalog: true,
          equipmentHint,
        });

        const promptInput =
          options.isRevision && currentProgramRef.current
            ? `${summarizeProgramForRevision(currentProgramRef.current)}\n\nKullanıcının değişiklik isteği: ${userRequestText}\nTüm programı güncelleyerek status: "program" ile döndür.`
            : buildProgramPromptFromAnswers(interviewAnswersRef.current, userRequestText);

        let replyText: string;
        if (useCloud) {
          const cloudReply = await callCloudAiCoach({
            mode: 'program',
            input: promptInput,
            systemInstruction,
            responseFormat: PROGRAM_INTERVIEW_RESPONSE_FORMAT,
            model: activeModel,
          });
          replyText = cloudReply.text;
          if (cloudReply.quota) setCloudQuota(cloudReply.quota);
        } else {
          const reply = await createGeminiInteraction({
            apiKey: activeKey,
            model: activeModel,
            cachedModels,
            thinkingMode: 'off',
            maxOutputTokens: 2048,
            input: promptInput,
            systemInstruction,
            responseFormat: PROGRAM_INTERVIEW_RESPONSE_FORMAT,
            signal: controller.signal,
          });
          await syncResolvedModel(reply.model, activeKey);
          replyText = reply.text;
        }

        const parsed = parseProgramInterviewTurn(replyText);
        if (parsed.status === 'program') {
          currentProgramRef.current = parsed.program;
          const progMsg: ChatMessage = {
            id: makeMessageId('a'),
            role: 'assistant',
            text: parsed.message,
            program: parsed.program,
            quickReplies: parsed.quickReplies,
          };
          setMessages((prev) => [...prev, progMsg]);
          persistMessage('program', progMsg);
        } else {
          const questionMsg: ChatMessage = {
            id: makeMessageId('a'),
            role: 'assistant',
            text: parsed.message,
            quickReplies: parsed.quickReplies,
            step: { current: parsed.step, total: parsed.totalSteps },
          };
          setMessages((prev) => [...prev, questionMsg]);
          persistMessage('program', questionMsg);
        }
        scrollToBottom();
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Program hazırlanamadı.';
        const errMsg: ChatMessage = { id: makeMessageId('e'), role: 'error', text: message, retryText: userRequestText };
        setMessages((prev) => [...prev, errMsg]);
        persistMessage('program', errMsg);
        scrollToBottom();
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setSending(false);
        setStreamingStarted(false);
      }
    },
    [apiKey, cachedModels, cloudUser, db, includeUserData, makeMessageId, model, persistMessage, scrollToBottom, setCloudQuota, setInput, setMessages, syncResolvedModel],
  );

  const showLocalInterviewStep = useCallback(
    (stepIndex: number) => {
      const step = PROGRAM_INTERVIEW_STEPS[stepIndex];
      if (!step) return;
      interviewStepRef.current = stepIndex;
      const msg: ChatMessage = {
        id: makeMessageId('a'),
        role: 'assistant',
        text: step.question,
        quickReplies: [...step.quickReplies],
        step: { current: stepIndex + 1, total: PROGRAM_INTERVIEW_STEPS.length },
      };
      setMessages((prev) => [...prev, msg]);
      persistMessage('program', msg);
      scrollToBottom();
    },
    [makeMessageId, persistMessage, scrollToBottom, setMessages],
  );

  const startProgramInterview = useCallback(
    (resetStorage = true) => {
      clearStreamTimer();
      abortRef.current?.abort();
      historyRef.current = [];
      interviewAnswersRef.current = {};
      interviewStepRef.current = 0;
      currentProgramRef.current = null;
      setSending(false);
      setStreamingStarted(false);
      setMode('program');
      setInput('');
      const firstStep = PROGRAM_INTERVIEW_STEPS[0];
      const firstMsg: ChatMessage = {
        id: makeMessageId('a'),
        role: 'assistant',
        text: firstStep.question,
        quickReplies: [...firstStep.quickReplies],
        step: { current: 1, total: PROGRAM_INTERVIEW_STEPS.length },
      };
      setMessages([firstMsg]);
      if (resetStorage) {
        void clearCoachMessages(db, 'program')
          .then(() => {
            persistMessage('program', firstMsg);
          })
          .catch(() => {});
      } else {
        persistMessage('program', firstMsg);
      }
    },
    [clearStreamTimer, db, makeMessageId, persistMessage, setInput, setMessages],
  );

  useEffect(() => {
    if (paramMode !== 'program' || !loaded || !hasAiAccess || handledModeStartRef.current) return;
    handledModeStartRef.current = true;
    const timer = setTimeout(() => {
      startProgramInterview();
    }, 0);
    return () => clearTimeout(timer);
  }, [hasAiAccess, loaded, paramMode, startProgramInterview]);

  const handleQuickSetup = async () => {
    const trimmed = setupKey.trim();
    if (!trimmed) {
      setSetupError('Lütfen Google AI Studio anahtarını yapıştır.');
      return;
    }
    setSetupBusy(true);
    setSetupError('');
    try {
      const result = await testGeminiConnection(trimmed, model);
      await saveGeminiSettings(db, {
        apiKey: trimmed,
        model: result.model,
        cachedModels: result.models,
      });
      setApiKey(trimmed);
      setModel(result.model);
      setCachedModels(result.models);
      setSetupKey('');
      if (paramMode === 'program') {
        handledModeStartRef.current = true;
        startProgramInterview();
      }
    } catch (error) {
      setSetupError(error instanceof Error ? error.message : 'Anahtar doğrulanamadı.');
    } finally {
      setSetupBusy(false);
    }
  };

  const handleResetChat = () => {
    clearStreamTimer();
    abortRef.current?.abort();
    historyRef.current = [];
    setSending(false);
    setStreamingStarted(false);
    if (mode === 'program') {
      startProgramInterview(true);
    } else {
      setMessages([]);
      void clearCoachMessages(db, 'chat').catch(() => {});
    }
  };

  const switchMode = (nextMode: CoachMode) => {
    if (nextMode === mode) return;
    clearStreamTimer();
    abortRef.current?.abort();
    historyRef.current = [];
    setSending(false);
    setStreamingStarted(false);
    setInput('');
    setMode(nextMode);
    void loadMessagesForMode(nextMode).then((restored) => {
      if (nextMode === 'program' && restored.length === 0) {
        startProgramInterview(false);
      } else {
        setMessages(restored);
      }
    });
  };

  const handleProgramUserInput = (rawText: string) => {
    const userMsg: ChatMessage = { id: makeMessageId('u'), role: 'user', text: rawText };
    setMessages((prev) => [...prev, userMsg]);
    persistMessage('program', userMsg);
    setInput('');
    scrollToBottom();

    if (currentProgramRef.current) {
      void generateOrReviseProgram(rawText, { showUserBubble: false, isRevision: true });
      return;
    }

    const wantsNow = GENERATE_NOW_PATTERN.test(rawText);
    const currentStep = PROGRAM_INTERVIEW_STEPS[interviewStepRef.current];
    if (currentStep && !wantsNow) {
      interviewAnswersRef.current[currentStep.key] = rawText;
    }

    if (!wantsNow && interviewStepRef.current < PROGRAM_INTERVIEW_STEPS.length - 1) {
      showLocalInterviewStep(interviewStepRef.current + 1);
      return;
    }

    void generateOrReviseProgram(wantsNow ? rawText : '', {
      showUserBubble: false,
      isRevision: false,
    });
  };

  const sendMessage = async (rawText?: string) => {
    const text = (rawText ?? input).trim();
    if (!text || sending || !hasAiAccess) return;

    if (mode === 'program') {
      handleProgramUserInput(text);
      return;
    }

    const userMessage: ChatMessage = {
      id: makeMessageId('u'),
      role: 'user',
      text,
    };
    const assistantId = makeMessageId('a');
    let streamedAny = false;

    setMessages((prev) => [...prev, userMessage]);
    persistMessage('chat', userMessage);
    setInput('');
    setSending(true);
    setStreamingStarted(false);
    streamBufferRef.current = '';
    clearStreamTimer();
    scrollToBottom();

    const controller = new AbortController();
    abortRef.current = controller;

    const flushStream = () => {
      streamTimerRef.current = null;
      const snapshot = streamBufferRef.current;
      if (!snapshot) return;
      if (!streamedAny) {
        streamedAny = true;
        setStreamingStarted(true);
        setMessages((prev) => [...prev, { id: assistantId, role: 'assistant', text: snapshot }]);
      } else {
        setMessages((prev) =>
          prev.map((item) => (item.id === assistantId ? { ...item, text: snapshot } : item)),
        );
      }
      scrollToBottom(true);
    };

    try {
      const systemInstruction = await buildCoachSystemInstruction(db, {
        includeUserData,
        exerciseId: focusExerciseId,
      });
      let replyText: string;
      if (usingCloudProxy) {
        const cloudReply = await callCloudAiCoach({
          mode: 'chat',
          input: text,
          history: historyRef.current.slice(-10),
          systemInstruction,
          model,
        });
        replyText = cloudReply.text;
        if (cloudReply.quota) setCloudQuota(cloudReply.quota);
      } else {
        const reply = await createGeminiInteraction({
          apiKey,
          model,
          cachedModels,
          thinkingMode: 'off',
          maxOutputTokens: 700,
          input: text,
          history: historyRef.current.slice(-10),
          systemInstruction,
          signal: controller.signal,
          onChunk: (accumulated) => {
            if (!accumulated) return;
            streamBufferRef.current = accumulated;
            if (!streamedAny) {
              flushStream();
            } else if (streamTimerRef.current === null) {
              streamTimerRef.current = setTimeout(flushStream, 60);
            }
          },
        });
        clearStreamTimer();
        await syncResolvedModel(reply.model, apiKey);
        replyText = reply.text;
      }
      clearStreamTimer();
      historyRef.current = [
        ...historyRef.current,
        { role: 'user' as const, text },
        { role: 'model' as const, text: replyText },
      ].slice(-10);

      const finalMsg: ChatMessage = { id: assistantId, role: 'assistant', text: replyText };
      if (streamedAny) {
        setMessages((prev) =>
          prev.map((item) => (item.id === assistantId ? finalMsg : item)),
        );
      } else {
        setMessages((prev) => [...prev, finalMsg]);
      }
      persistMessage('chat', finalMsg);
      scrollToBottom();
    } catch (error) {
      clearStreamTimer();
      const message = error instanceof Error ? error.message : 'Yanıt alınamadı.';
      const errMsg: ChatMessage = { id: makeMessageId('e'), role: 'error', text: message, retryText: text };
      setMessages((prev) => {
        const cleaned = streamedAny ? prev.filter((item) => item.id !== assistantId) : prev;
        return [...cleaned, errMsg];
      });
      persistMessage('chat', errMsg);
      scrollToBottom();
    } finally {
      clearStreamTimer();
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setSending(false);
      setStreamingStarted(false);
    }
  };

  const activeModelLabel =
    cachedModels.find((item) => item.id === model)?.label ?? (model === 'auto' ? 'Otomatik' : model);
  const lastAssistantMessage = [...messages].reverse().find((item) => item.role === 'assistant');

  if (!loaded) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
        </View>
      </SafeAreaView>
    );
  }

  if (!hasAiAccess) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <ScrollView contentContainerStyle={styles.setupContent} keyboardShouldPersistTaps="handled">
          <Text style={styles.eyebrow}>YAPAY ZEKA ANTRENMAN KOÇU</Text>
          <Text style={styles.title}>AI Koç&apos;u aç</Text>
          <Text style={styles.subtitle}>
            API anahtarı gerekmeden ücretsiz bulut hesabınla hemen başla (günde 20 sohbet · 3 program) veya gelişmiş kullanıcılar için kendi Gemini API anahtarını bağla.
          </Text>

          <View style={styles.setupCard}>
            <Text style={styles.stepTitle}>Önerilen · Ücretsiz Bulut Hesabı</Text>
            <Text style={styles.stepDesc}>
              Ayarlar ekranından birkaç saniyede bulut hesabına giriş yap; tüm programların cihazlar arasında eşitlensin ve AI Koç anahtar istemeden çalışsın.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/settings')}
              style={styles.primaryButton}
            >
              <Text style={styles.primaryButtonText}>Ayarlar&apos;dan bulut hesabı aç</Text>
            </Pressable>
          </View>

          <View style={styles.setupCard}>
            <Text style={styles.stepTitle}>Gelişmiş · Kendi Gemini API Anahtarın (BYOK)</Text>
            <View style={styles.stepRow}>
              <View style={styles.stepBadge}><Text style={styles.stepBadgeText}>1</Text></View>
              <View style={styles.stepCopy}>
                <Text style={styles.stepTitle}>Ücretsiz anahtar oluştur</Text>
                <Text style={styles.stepDesc}>Google hesabınla Google AI Studio&apos;yu aç ve &quot;Create API key&quot; düğmesine bas.</Text>
                <Pressable
                  accessibilityRole="link"
                  onPress={() => void Linking.openURL(GEMINI_API_KEY_STUDIO_URL)}
                  style={styles.studioLink}
                >
                  <Text style={styles.studioLinkText}>Google AI Studio&apos;yu aç</Text>
                  <Text style={styles.external}>↗</Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.stepDivider} />

            <View style={styles.stepRow}>
              <View style={styles.stepBadge}><Text style={styles.stepBadgeText}>2</Text></View>
              <View style={styles.stepCopy}>
                <Text style={styles.stepTitle}>Anahtarını yapıştır</Text>
                <Text style={styles.stepDesc}>Anahtar yalnızca bu cihazda saklanır, başka hiçbir sunucuya gönderilmez.</Text>
                <TextInput
                  accessibilityLabel="Gemini API Anahtarı"
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!setupBusy}
                  onChangeText={setSetupKey}
                  onSubmitEditing={() => void handleQuickSetup()}
                  placeholder="AQ.... veya AIza..."
                  placeholderTextColor={colors.muted}
                  returnKeyType="done"
                  secureTextEntry
                  style={styles.setupInput}
                  value={setupKey}
                />
                {setupError ? <Text style={styles.errorText}>{setupError}</Text> : null}
                <View style={styles.setupActions}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={setupBusy}
                    onPress={() => void handleQuickSetup()}
                    style={[styles.primaryButton, setupBusy && styles.disabled]}
                  >
                    {setupBusy ? (
                      <ActivityIndicator color={colors.background} size="small" />
                    ) : (
                      <Text style={styles.primaryButtonText}>Doğrula ve bağlan</Text>
                    )}
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    disabled={setupBusy}
                    onPress={() => router.push('/settings')}
                    style={styles.secondaryButton}
                  >
                    <Text style={styles.secondaryButtonText}>Ayarlar</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View style={styles.headerTitleGroup}>
              <Text style={styles.eyebrow}>FORMA · {activeModelLabel.toLocaleUpperCase('tr-TR')}</Text>
              <Text style={styles.chatTitle}>{mode === 'program' ? 'AI Program Hazırla' : 'AI Koç'}</Text>
            </View>
            <View style={styles.headerActions}>
              {messages.length > 0 ? (
                <Pressable accessibilityRole="button" onPress={handleResetChat} style={styles.headerChip}>
                  <Text style={styles.headerChipText}>{mode === 'program' ? 'Baştan başla' : 'Yeni sohbet'}</Text>
                </Pressable>
              ) : null}
              <Pressable accessibilityLabel="Ayarlar" accessibilityRole="button" onPress={() => router.push('/settings')} style={styles.headerChip}>
                <Text style={styles.headerChipText}>⚙</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.modeTabs}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: mode === 'chat' }}
              onPress={() => switchMode('chat')}
              style={[styles.modeTab, mode === 'chat' && styles.modeTabActive]}
            >
              <Text style={[styles.modeTabText, mode === 'chat' && styles.modeTabTextActive]}>Sohbet</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: mode === 'program' }}
              onPress={() => switchMode('program')}
              style={[styles.modeTab, mode === 'program' && styles.modeTabActive]}
            >
              <Text style={[styles.modeTabText, mode === 'program' && styles.modeTabTextActive]}>✦ Program Hazırla</Text>
            </Pressable>
          </View>

          <View style={styles.contextBar}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: includeUserData }}
              onPress={() => setIncludeUserData((prev) => !prev)}
              style={[styles.contextChip, includeUserData && styles.contextChipActive]}
            >
              <Text style={[styles.contextChipText, includeUserData && styles.contextChipTextActive]}>
                {includeUserData ? '◉ Program ve geçmiş dahil' : '○ Sadece genel sohbet'}
              </Text>
            </Pressable>

            {usingCloudProxy && cloudQuota ? (
              <View style={styles.stepPill}>
                <Text style={styles.stepPillText}>
                  Kalan hak: {Math.max(0, cloudQuota.chatLimit - cloudQuota.chatUsed)}/{cloudQuota.chatLimit} sohbet · {Math.max(0, cloudQuota.programLimit - cloudQuota.programUsed)}/{cloudQuota.programLimit} program
                </Text>
              </View>
            ) : null}

            {mode === 'program' && lastAssistantMessage?.step && !lastAssistantMessage.program ? (
              <View style={styles.stepPill}>
                <Text style={styles.stepPillText}>
                  Soru {lastAssistantMessage.step.current} / {lastAssistantMessage.step.total}
                </Text>
              </View>
            ) : null}

            {mode === 'chat' && focusExerciseId && focusExerciseName ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Odak hareketi kaldır"
                onPress={() => {
                  setDismissedExerciseId(focusExerciseId);
                  setFocusExerciseName(null);
                }}
                style={styles.focusChip}
              >
                <Text style={styles.focusChipText} numberOfLines={1}>Hareket: {focusExerciseName} ×</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.messagesContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            !sending ? (
              <View style={styles.welcomeBox}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => switchMode('program')}
                  style={styles.programCta}
                >
                  <View style={styles.programCtaMark}><Text style={styles.programCtaMarkText}>✦</Text></View>
                  <View style={styles.programCtaCopy}>
                    <Text style={styles.programCtaTitle}>Sorular sorarak bana program hazırla</Text>
                    <Text style={styles.programCtaBody}>Hedefini, ekipmanını ve günlerini sorup doğrudan Programlarım&apos;a kaydeder.</Text>
                  </View>
                  <Text style={styles.promptArrow}>›</Text>
                </Pressable>

                <Text style={styles.welcomeTitle}>Veya serbestçe sor</Text>
                <View style={styles.promptList}>
                  {QUICK_PROMPTS.map((prompt) => (
                    <Pressable
                      key={prompt}
                      accessibilityRole="button"
                      disabled={sending}
                      onPress={() => void sendMessage(prompt)}
                      style={styles.promptCard}
                    >
                      <Text style={styles.promptText}>{prompt}</Text>
                      <Text style={styles.promptArrow}>↗</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : undefined
          }
          renderItem={({ item: message, index }) => {
            const isLatest = index === messages.length - 1;
            return (
              <View style={styles.messageGroup}>
                <View
                  style={[
                    styles.bubble,
                    message.role === 'user'
                      ? styles.userBubble
                      : message.role === 'error'
                        ? styles.errorBubble
                        : styles.assistantBubble,
                  ]}
                >
                  {message.role === 'assistant' ? (
                    <Text style={styles.bubbleLabel}>
                      {mode === 'program' ? 'FORMA PROGRAM KOÇU' : 'FORMA KOÇ'}
                    </Text>
                  ) : message.role === 'error' ? (
                    <Text style={styles.errorLabel}>HATA</Text>
                  ) : null}
                  <Text
                    selectable
                    style={[
                      styles.bubbleText,
                      message.role === 'user' && styles.userBubbleText,
                      message.role === 'error' && styles.errorBubbleText,
                    ]}
                  >
                    {message.text}
                  </Text>
                  {message.role === 'error' && isLatest && !sending ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        const retryValue = message.retryText ?? '';
                        setMessages((prev) => prev.filter((item) => item.id !== message.id));
                        if (mode === 'program') {
                          void generateOrReviseProgram(retryValue, {
                            showUserBubble: false,
                            isRevision: Boolean(currentProgramRef.current),
                          });
                        } else if (retryValue) {
                          void sendMessage(retryValue);
                        }
                      }}
                      style={styles.retryButton}
                    >
                      <Text style={styles.retryButtonText}>↻ Tekrar dene</Text>
                    </Pressable>
                  ) : null}
                </View>

                {message.program ? <AiProgramCard program={message.program} /> : null}

                {isLatest && !sending && message.quickReplies && message.quickReplies.length > 0 ? (
                  <View style={styles.quickRepliesWrap}>
                    {message.quickReplies.map((replyOption) => (
                      <Pressable
                        key={replyOption}
                        accessibilityRole="button"
                        onPress={() => void sendMessage(replyOption)}
                        style={styles.quickReplyChip}
                      >
                        <Text style={styles.quickReplyText}>{replyOption}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </View>
            );
          }}
          ListFooterComponent={
            sending && !streamingStarted ? (
              <View style={[styles.bubble, styles.assistantBubble, styles.thinkingBubble]}>
                <ActivityIndicator color={colors.accent} size="small" />
                <Text style={styles.thinkingText}>
                  {mode === 'program' ? 'Kişisel programın hazırlanıyor…' : 'Koç yanıtlıyor…'}
                </Text>
              </View>
            ) : undefined
          }
        />

        <View style={styles.composerWrap}>
          <View style={styles.composer}>
            <TextInput
              accessibilityLabel="Koça mesaj yaz"
              editable={!sending}
              multiline
              onChangeText={setInput}
              placeholder={
                mode === 'program'
                  ? 'Cevabını yaz veya değişiklik iste…'
                  : 'Hareket, program veya gelişimin hakkında sor…'
              }
              placeholderTextColor={colors.muted}
              style={styles.composerInput}
              value={input}
            />
            {sending ? (
              <Pressable
                accessibilityLabel="Yanıtı durdur"
                accessibilityRole="button"
                onPress={() => abortRef.current?.abort()}
                style={styles.stopButton}
              >
                <Text style={styles.stopButtonText}>■</Text>
              </Pressable>
            ) : (
              <Pressable
                accessibilityLabel="Gönder"
                accessibilityRole="button"
                disabled={!input.trim()}
                onPress={() => void sendMessage()}
                style={[styles.sendButton, !input.trim() && styles.disabled]}
              >
                <Text style={styles.sendButtonText}>↑</Text>
              </Pressable>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { backgroundColor: colors.background, flex: 1 },
  flex: { flex: 1 },
  center: { alignItems: 'center', flex: 1, justifyContent: 'center' },
  setupContent: { alignSelf: 'center', gap: 14, maxWidth: 720, padding: 20, paddingBottom: 40, width: '100%' },
  eyebrow: { color: colors.accentDark, fontSize: 10, fontWeight: '900', letterSpacing: 1.5 },
  title: { color: colors.ink, fontSize: 32, fontWeight: '900', letterSpacing: -1, marginTop: -4 },
  subtitle: { color: colors.muted, fontSize: 13, lineHeight: 20, marginTop: -6 },
  setupCard: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.card, borderWidth: 1, gap: 18, marginTop: 6, padding: 18 },
  stepRow: { alignItems: 'flex-start', flexDirection: 'row', gap: 12 },
  stepBadge: { alignItems: 'center', backgroundColor: colors.accent, borderRadius: 12, height: 28, justifyContent: 'center', width: 28 },
  stepBadgeText: { color: colors.background, fontSize: 13, fontWeight: '900' },
  stepCopy: { flex: 1, gap: 8 },
  stepTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  stepDesc: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  stepDivider: { backgroundColor: colors.line, height: 1 },
  studioLink: { alignItems: 'center', alignSelf: 'flex-start', backgroundColor: colors.soft, borderRadius: radius.pill, flexDirection: 'row', gap: 8, marginTop: 2, paddingHorizontal: 13, paddingVertical: 10 },
  studioLinkText: { color: colors.ink, fontSize: 12, fontWeight: '800' },
  external: { color: colors.accentDark, fontSize: 14, fontWeight: '900' },
  setupInput: { backgroundColor: colors.dark, borderColor: colors.line, borderRadius: radius.control, borderWidth: 1, color: colors.ink, fontSize: 13, height: 46, paddingHorizontal: 14 },
  setupActions: { flexDirection: 'row', gap: 8, marginTop: 2 },
  primaryButton: { alignItems: 'center', backgroundColor: colors.accent, borderRadius: radius.control, flex: 1, justifyContent: 'center', minHeight: 46, paddingHorizontal: 16 },
  primaryButtonText: { color: colors.background, fontSize: 13, fontWeight: '900' },
  secondaryButton: { alignItems: 'center', backgroundColor: colors.soft, borderRadius: radius.control, justifyContent: 'center', minHeight: 46, paddingHorizontal: 16 },
  secondaryButtonText: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  errorText: { color: '#FFB4AC', fontSize: 12, fontWeight: '700', lineHeight: 18 },
  disabled: { opacity: 0.45 },

  header: { alignSelf: 'center', borderBottomColor: colors.line, borderBottomWidth: 1, gap: 10, maxWidth: 720, paddingHorizontal: 20, paddingBottom: 12, paddingTop: 10, width: '100%' },
  headerTop: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  headerTitleGroup: { flex: 1 },
  chatTitle: { color: colors.ink, fontSize: 24, fontWeight: '900', letterSpacing: -0.6 },
  headerActions: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  headerChip: { backgroundColor: colors.soft, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 8 },
  headerChipText: { color: colors.ink, fontSize: 12, fontWeight: '800' },
  modeTabs: { backgroundColor: colors.dark, borderColor: colors.line, borderRadius: radius.control, borderWidth: 1, flexDirection: 'row', gap: 4, padding: 4 },
  modeTab: { alignItems: 'center', borderRadius: 12, flex: 1, justifyContent: 'center', paddingVertical: 9 },
  modeTabActive: { backgroundColor: colors.accent },
  modeTabText: { color: colors.muted, fontSize: 12, fontWeight: '800' },
  modeTabTextActive: { color: colors.background, fontWeight: '900' },
  contextBar: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  contextChip: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.pill, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 6 },
  contextChipActive: { backgroundColor: 'rgba(198, 243, 107, 0.14)', borderColor: colors.accent },
  contextChipText: { color: colors.muted, fontSize: 11, fontWeight: '800' },
  contextChipTextActive: { color: colors.accent },
  stepPill: { backgroundColor: colors.soft, borderRadius: radius.pill, paddingHorizontal: 11, paddingVertical: 6 },
  stepPillText: { color: colors.ink, fontSize: 11, fontWeight: '800' },
  focusChip: { backgroundColor: colors.soft, borderRadius: radius.pill, maxWidth: '100%', paddingHorizontal: 11, paddingVertical: 6 },
  focusChipText: { color: colors.ink, fontSize: 11, fontWeight: '800' },

  messagesContent: { alignSelf: 'center', gap: 14, maxWidth: 720, padding: 20, paddingBottom: 24, width: '100%' },
  welcomeBox: { gap: 12, paddingTop: 4 },
  programCta: {
    alignItems: 'center',
    backgroundColor: 'rgba(198, 243, 107, 0.12)',
    borderColor: colors.accent,
    borderRadius: radius.card,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 12,
    padding: 16,
  },
  programCtaMark: { alignItems: 'center', backgroundColor: colors.accent, borderRadius: 14, height: 42, justifyContent: 'center', width: 42 },
  programCtaMarkText: { color: colors.background, fontSize: 20, fontWeight: '900' },
  programCtaCopy: { flex: 1, gap: 4 },
  programCtaTitle: { color: colors.ink, fontSize: 15, fontWeight: '900' },
  programCtaBody: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  welcomeTitle: { color: colors.ink, fontSize: 16, fontWeight: '900', marginTop: 6 },
  promptList: { gap: 9 },
  promptCard: { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.card, borderWidth: 1, flexDirection: 'row', gap: 12, justifyContent: 'space-between', padding: 15 },
  promptText: { color: colors.ink, flex: 1, fontSize: 13, fontWeight: '700', lineHeight: 19 },
  promptArrow: { color: colors.accent, fontSize: 17, fontWeight: '900' },

  messageGroup: { gap: 10 },
  bubble: { borderRadius: radius.card, gap: 6, maxWidth: '92%', padding: 14 },
  userBubble: { alignSelf: 'flex-end', backgroundColor: colors.accent },
  assistantBubble: { alignSelf: 'flex-start', backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1 },
  errorBubble: { alignSelf: 'flex-start', backgroundColor: 'rgba(197, 78, 68, 0.2)', borderColor: colors.danger, borderWidth: 1 },
  bubbleLabel: { color: colors.accentDark, fontSize: 9, fontWeight: '900', letterSpacing: 1.2 },
  errorLabel: { color: '#FFB4AC', fontSize: 9, fontWeight: '900', letterSpacing: 1.2 },
  bubbleText: { color: colors.ink, fontSize: 14, lineHeight: 21 },
  userBubbleText: { color: colors.background, fontWeight: '700' },
  errorBubbleText: { color: '#FFB4AC', fontSize: 13, fontWeight: '700' },
  retryButton: { alignSelf: 'flex-start', backgroundColor: colors.soft, borderRadius: radius.pill, marginTop: 6, paddingHorizontal: 13, paddingVertical: 8 },
  retryButtonText: { color: colors.ink, fontSize: 12, fontWeight: '800' },
  thinkingBubble: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  thinkingText: { color: colors.muted, fontSize: 13, fontWeight: '700' },

  quickRepliesWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quickReplyChip: {
    backgroundColor: colors.soft,
    borderColor: colors.line,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  quickReplyText: { color: colors.ink, fontSize: 12, fontWeight: '800' },

  composerWrap: { alignSelf: 'center', borderTopColor: colors.line, borderTopWidth: 1, maxWidth: 720, paddingHorizontal: 16, paddingVertical: 12, width: '100%' },
  composer: { alignItems: 'flex-end', backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.card, borderWidth: 1, flexDirection: 'row', gap: 8, padding: 8 },
  composerInput: { color: colors.ink, flex: 1, fontSize: 14, maxHeight: 120, minHeight: 40, paddingHorizontal: 10, paddingVertical: 8 },
  sendButton: { alignItems: 'center', backgroundColor: colors.accent, borderRadius: radius.pill, height: 40, justifyContent: 'center', width: 40 },
  sendButtonText: { color: colors.background, fontSize: 18, fontWeight: '900' },
  stopButton: { alignItems: 'center', backgroundColor: colors.danger, borderRadius: radius.pill, height: 40, justifyContent: 'center', width: 40 },
  stopButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },
});
