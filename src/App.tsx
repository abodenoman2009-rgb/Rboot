import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Globe,
  History,
  LogIn,
  MessageSquare,
  Mic,
  MicOff,
  Palette,
  Radio,
  Search,
  Send,
  Square,
  Volume2,
  WifiOff,
} from 'lucide-react';
import {
  ANIMATION_CATALOG,
  ARABIC_DIALECTS,
  DEFAULT_USER_SETTINGS,
  getVoicePreset,
} from './shared/catalog';
import {
  parseDialectSwitchCommand,
  parseMovementCommand,
} from './shared/commands';
import type {
  AnimationState,
  ChatMessage,
  ConversationSummary,
  EmotionState,
  RobotStateMode,
  SearchSource,
  UserSettings,
  VoiceId,
} from './shared/types';
import { auth, logOut, signInWithGoogle, type User } from './lib/firebase';
import {
  clearAllConversationsRemote,
  deleteConversationRemote,
  ensureUserProfile,
  fetchConversationMessages,
  fetchConversations,
  loadLocalCache,
  loadLocalSettings,
  persistConversationExchange,
  saveLocalCache,
  saveLocalSettings,
  updateUserSettingsRemote,
} from './lib/memoryStore';
import { RobotStage } from './three/RobotStage';
import { useAudioEngine } from './hooks/useAudioEngine';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ControlDrawer, type DrawerTab } from './components/ControlDrawer';

function makeId(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

const MODE_LABELS: Record<RobotStateMode, string> = {
  idle: 'جاهز للتفاعل',
  listening: 'يستمع إليك الآن',
  thinking: 'يفكر في الإجابة',
  searching: 'يبحث في الويب',
  talking: 'يتحدث معك',
};

export default function App() {
  const isOnline = useOnlineStatus();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [saveMemory, setSaveMemory] = useState(true);

  const [settings, setSettings] = useState<UserSettings>(() => loadLocalSettings());
  const [animation, setAnimation] = useState<AnimationState>('idle');
  const [emotion, setEmotion] = useState<EmotionState>('neutral');
  const [robotMode, setRobotMode] = useState<RobotStateMode>('idle');
  const [moveTarget, setMoveTarget] = useState<{ x: number; z: number } | null>(null);

  const [activeConvId, setActiveConvId] = useState<string>(() => makeId('conv'));
  const [conversations, setConversations] = useState<ConversationSummary[]>(
    () => loadLocalCache().conversations
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [drawerTab, setDrawerTab] = useState<DrawerTab>(null);
  const [showTranscript, setShowTranscript] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [exportGLBFn, setExportGLBFn] = useState<(() => Promise<void>) | null>(null);

  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const activeConvIdRef = useRef(activeConvId);
  activeConvIdRef.current = activeConvId;

  // Firebase Auth subscription & remote profile/history sync
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) return;

      try {
        const profile = await ensureUserProfile(nextUser);
        setSettings(profile.settings);
        saveLocalSettings(profile.settings);
        setSaveMemory(profile.saveMemory);

        const convs = await fetchConversations(nextUser.uid);
        setConversations(convs);
      } catch (err) {
        console.error('Failed to load user profile:', err);
      }
    });
    return unsub;
  }, []);

  // Scroll transcript when messages update
  useEffect(() => {
    if (showTranscript) {
      transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, showTranscript]);

  // Cache local settings & offline transcript snapshot
  useEffect(() => {
    saveLocalSettings(settings);
  }, [settings]);

  const handleUpdateSettings = useCallback(
    (patch: Partial<UserSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        saveLocalSettings(next);
        if (user) {
          updateUserSettingsRemote(user.uid, next).catch((err) =>
            console.error('Settings sync failed:', err)
          );
        }
        return next;
      });
    },
    [user]
  );

  const handleExportReady = useCallback((fn: () => Promise<void>) => {
    setExportGLBFn(() => fn);
  }, []);

  const persistTurnIfAllowed = useCallback(
    async (userMsg: ChatMessage, botMsg: ChatMessage) => {
      const convId = activeConvIdRef.current;
      const prevMsgs = messagesRef.current;
      const isNew = prevMsgs.length === 0;
      const title =
        prevMsgs.find((m) => m.role === 'user')?.text.slice(0, 60) ||
        userMsg.text.slice(0, 60);

      // Always keep local offline cache updated if memory saving is on
      if (saveMemory) {
        const nextConvs = [
          {
            id: convId,
            title,
            dialect: settingsRef.current.dialect,
            language: settingsRef.current.language,
            messageCount: prevMsgs.length + 2,
            lastMessagePreview: botMsg.text.slice(0, 120),
            updatedAt: Date.now(),
          },
          ...conversations.filter((c) => c.id !== convId),
        ];
        setConversations(nextConvs);
        const cache = loadLocalCache();
        cache.messagesByConv[convId] = [...prevMsgs, userMsg, botMsg];
        saveLocalCache(nextConvs, cache.messagesByConv);
      }

      if (user && saveMemory) {
        try {
          await persistConversationExchange({
            uid: user.uid,
            conversationId: convId,
            isNewConversation: isNew,
            title,
            dialect: settingsRef.current.dialect,
            language: settingsRef.current.language,
            previousCount: prevMsgs.length,
            userMessage: userMsg,
            assistantMessage: botMsg,
          });
        } catch (err) {
          console.error('Failed to persist conversation to Firestore:', err);
        }
      }
    },
    [conversations, saveMemory, user]
  );

  const handleLiveModelTranscript = useCallback(
    (text: string, isFinal?: boolean) => {
      if (!isFinal) return;
      const botMsg: ChatMessage = {
        id: makeId('msg'),
        role: 'assistant',
        text,
        animation,
        emotion,
        sources: [],
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, botMsg]);
    },
    [animation, emotion]
  );

  const handleLiveAnimation = useCallback(
    (nextAnim: AnimationState, nextEmotion: EmotionState) => {
      setAnimation(nextAnim);
      setEmotion(nextEmotion);
    },
    []
  );

  // Ref bridge so sendMessage and useAudioEngine avoid circular dependencies
  const processInputRef = useRef<
    (text: string, forceSearch?: boolean, fromVoice?: boolean) => Promise<void>
  >(async () => {});

  const audioEngine = useAudioEngine({
    settings,
    onUserTranscript: async (transcript) => {
      await processInputRef.current(transcript, false, true);
    },
    onLiveModelTranscript: handleLiveModelTranscript,
    onLiveAnimation: handleLiveAnimation,
    onError: (msg) => setErrorBanner(msg),
  });

  // Sync Robo Baby visual state with audio engine status
  useEffect(() => {
    if (audioEngine.isRecording || audioEngine.isLiveConnected) {
      setRobotMode('listening');
      if (animation === 'idle' || animation === 'sleeping') {
        setAnimation('listening');
        setEmotion('listening');
      }
    } else if (audioEngine.isSpeaking) {
      setRobotMode('talking');
    } else if (!isSending && !audioEngine.isTranscribing) {
      setRobotMode('idle');
    }
  }, [
    animation,
    audioEngine.isLiveConnected,
    audioEngine.isRecording,
    audioEngine.isSpeaking,
    audioEngine.isTranscribing,
    isSending,
  ]);

  const handleTriggerAnimation = useCallback(
    (anim: AnimationState) => {
      setAnimation(anim);
      if (anim === 'walking') {
        setMoveTarget({ x: 0.75, z: 0.65 });
      } else if (anim === 'running') {
        setMoveTarget({ x: -0.85, z: 0.75 });
      } else if (anim === 'sitting' || anim === 'standing' || anim === 'sleeping') {
        setMoveTarget({ x: 0, z: 0 });
      } else {
        setMoveTarget(null);
      }

      if (anim === 'happy' || anim === 'dancing' || anim === 'waving') {
        setEmotion('happy');
      } else if (anim === 'laughing') {
        setEmotion('laughing');
      } else if (anim === 'sad') {
        setEmotion('sad');
      } else if (anim === 'surprised') {
        setEmotion('surprised');
      } else if (anim === 'thinking') {
        setEmotion('thinking');
      } else if (anim === 'sleeping') {
        setEmotion('sleeping');
      } else if (anim === 'listening') {
        setEmotion('listening');
      } else {
        setEmotion('neutral');
      }
    },
    []
  );

  const processUserMessage = useCallback(
    async (rawInput: string, forceSearch = false, fromVoice = false) => {
      const text = rawInput.trim();
      if (!text || isSending) return;

      setErrorBanner(null);
      audioEngine.stopSpeaking();

      const userMsg: ChatMessage = {
        id: makeId('msg'),
        role: 'user',
        text,
        animation: 'listening',
        emotion: 'listening',
        sources: [],
        timestamp: Date.now(),
      };

      setMessages((prev) => [...prev, userMsg]);
      setInputText('');

      // 1. Check immediate 3D movement command (never confused with normal questions)
      const moveCmd = parseMovementCommand(text);
      if (moveCmd.isCommand && moveCmd.animation) {
        handleTriggerAnimation(moveCmd.animation);
        if (moveCmd.moveTarget) {
          setMoveTarget(moveCmd.moveTarget);
        }
        const isEnglish = /^[a-zA-Z0-9\s!?.,']+$/.test(text);
        const replyText = isEnglish ? moveCmd.replyEn! : moveCmd.replyAr!;
        const botMsg: ChatMessage = {
          id: makeId('msg'),
          role: 'assistant',
          text: replyText,
          animation: moveCmd.animation,
          emotion: moveCmd.emotion ?? 'happy',
          sources: [],
          timestamp: Date.now(),
        };
        setMessages((prev) => [...prev, botMsg]);
        await persistTurnIfAllowed(userMsg, botMsg);
        await audioEngine.speakText(replyText, undefined, botMsg.emotion);
        if (fromVoice && settingsRef.current.continuousMode) {
          audioEngine.startRecording();
        }
        return;
      }

      // 2. Check voice/text dialect switching command
      const switchedDialect = parseDialectSwitchCommand(text);
      if (switchedDialect) {
        handleUpdateSettings({ dialect: switchedDialect });
      }

      if (!isOnline) {
        const offlineNotice =
          'أنت غير متصل بالإنترنت حالياً. المحادثة الذكية والبحث المباشر يحتاجان إلى اتصال بالإنترنت، بينما يمكنك استعراض سجل المحادثات المحفوظ محلياً.';
        setErrorBanner(offlineNotice);
        return;
      }

      // 3. Call real AI Chat + Google Search Grounding backend
      setIsSending(true);
      setRobotMode(forceSearch ? 'searching' : 'thinking');
      setAnimation('thinking');
      setEmotion('thinking');

      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            history: messagesRef.current.slice(-10).map((m) => ({
              role: m.role,
              text: m.text,
            })),
            language: settingsRef.current.language,
            dialect: switchedDialect ?? settingsRef.current.dialect,
            autoDetectLang: settingsRef.current.autoDetectLang,
            forceSearch,
          }),
        });

        const data = (await res.json()) as {
          reply?: string;
          animation?: AnimationState;
          emotion?: EmotionState;
          sources?: SearchSource[];
          usedSearch?: boolean;
          error?: string;
        };

        if (!res.ok) {
          throw new Error(data.error || 'تعذر الحصول على رد من الذكاء الاصطناعي.');
        }

        const botAnim: AnimationState = data.animation || 'talking';
        const botEmotion: EmotionState = data.emotion || 'happy';
        const replyText = data.reply || 'أهلاً بك!';

        setAnimation(botAnim);
        setEmotion(botEmotion);
        setRobotMode('talking');

        const botMsg: ChatMessage = {
          id: makeId('msg'),
          role: 'assistant',
          text: replyText,
          animation: botAnim,
          emotion: botEmotion,
          sources: data.sources ?? [],
          usedSearch: data.usedSearch,
          timestamp: Date.now(),
        };

        setMessages((prev) => [...prev, botMsg]);
        await persistTurnIfAllowed(userMsg, botMsg);

        // Speak response aloud with real Gemini TTS + lip sync
        await audioEngine.speakText(replyText, undefined, botEmotion);

        // Settle cleanly back to idle after speaking unless sleeping/sitting
        if (botAnim === 'talking') {
          setAnimation('idle');
          setEmotion('happy');
        }
        setRobotMode('idle');

        if (fromVoice && settingsRef.current.continuousMode) {
          audioEngine.startRecording();
        }
      } catch (err) {
        setAnimation('sad');
        setEmotion('sad');
        setRobotMode('idle');
        setErrorBanner(
          err instanceof Error ? err.message : 'حدث خطأ أثناء الاتصال بالمساعد.'
        );
      } finally {
        setIsSending(false);
      }
    },
    [
      audioEngine,
      handleTriggerAnimation,
      handleUpdateSettings,
      isOnline,
      isSending,
      persistTurnIfAllowed,
    ]
  );

  processInputRef.current = processUserMessage;

  const handlePreviewVoice = useCallback(
    async (voiceId: VoiceId) => {
      const preset = getVoicePreset(voiceId);
      setAnimation('talking');
      setEmotion('happy');
      await audioEngine.speakText(
        `مرحباً! أنا روبو بيبي، وهذا هو ${preset.labelAr}.`,
        voiceId,
        'happy'
      );
      setAnimation('idle');
    },
    [audioEngine]
  );

  const handleSelectConversation = useCallback(
    async (convId: string) => {
      setActiveConvId(convId);
      if (user && isOnline) {
        try {
          const loaded = await fetchConversationMessages(user.uid, convId);
          setMessages(loaded);
          setShowTranscript(true);
          setDrawerTab(null);
          return;
        } catch (err) {
          console.error('Failed loading conversation:', err);
        }
      }
      const cached = loadLocalCache().messagesByConv[convId] ?? [];
      setMessages(cached);
      setShowTranscript(true);
      setDrawerTab(null);
    },
    [isOnline, user]
  );

  const handleNewConversation = useCallback(() => {
    setActiveConvId(makeId('conv'));
    setMessages([]);
    setAnimation('waving');
    setEmotion('happy');
    setDrawerTab(null);
  }, []);

  const handleDeleteConversation = useCallback(
    async (convId: string) => {
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      const cache = loadLocalCache();
      delete cache.messagesByConv[convId];
      saveLocalCache(
        cache.conversations.filter((c) => c.id !== convId),
        cache.messagesByConv
      );
      if (activeConvId === convId) {
        setActiveConvId(makeId('conv'));
        setMessages([]);
      }
      if (user) {
        await deleteConversationRemote(user.uid, convId);
      }
    },
    [activeConvId, user]
  );

  const handleClearAllMemory = useCallback(async () => {
    setConversations([]);
    setMessages([]);
    setActiveConvId(makeId('conv'));
    saveLocalCache([], {});
    if (user) {
      await clearAllConversationsRemote(user.uid);
    }
  }, [user]);

  const handleToggleSaveMemory = useCallback(
    async (next: boolean) => {
      setSaveMemory(next);
      if (user) {
        await updateUserSettingsRemote(user.uid, settings, next);
      }
    },
    [settings, user]
  );

  const lastAssistantMessage = [...messages]
    .reverse()
    .find((m) => m.role === 'assistant');

  const currentVoiceLabel = getVoicePreset(settings.voiceId).labelAr;
  const currentDialectLabel =
    ARABIC_DIALECTS.find((d) => d.id === settings.dialect)?.labelAr ?? 'تلقائي';
  const currentAnimLabel =
    ANIMATION_CATALOG.find((a) => a.id === animation)?.labelAr ?? animation;

  return (
    <div
      className="relative w-screen h-screen overflow-hidden bg-[#070b14] text-slate-100 select-none"
      data-robot-mode={robotMode}
      data-robot-animation={animation}
    >
      {/* Full-Viewport 3D Baby Robot Stage */}
      <div className="absolute inset-0 z-0">
        <RobotStage
          animation={animation}
          emotion={emotion}
          robotMode={robotMode}
          appearance={{
            outfit: settings.outfit,
            primaryColor: settings.primaryColor,
            accentColor: settings.accentColor,
            eyeColor: settings.eyeColor,
          }}
          ecoMode={settings.ecoMode}
          moveTarget={moveTarget}
          analyserNode={audioEngine.analyserNode}
          isSpeaking={audioEngine.isSpeaking}
          onExportReady={handleExportReady}
        />
      </div>

      {/* Top Navigation Bar (Clean 3-Zone Contract) */}
      <header className="relative z-20 flex items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6 py-3 bg-[#080d19]/90 border-b border-slate-800/80">
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            Robo Baby AI
          </h1>
          <span className="hidden lg:inline text-xs text-slate-400 whitespace-nowrap">
            {MODE_LABELS[robotMode]} · {currentAnimLabel}
          </span>
        </div>

        {/* Zone 2: Clean Single-Line Nav Actions */}
        <nav
          aria-label="أقسام المساعد"
          className="hidden md:flex items-center gap-5 text-xs font-semibold text-slate-300"
        >
          <button
            type="button"
            onClick={() => setDrawerTab('animations')}
            className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
          >
            الحركات (15)
          </button>
          <button
            type="button"
            onClick={() => setDrawerTab('voices')}
            className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
          >
            الأصوات واللهجات
          </button>
          <button
            type="button"
            onClick={() => setDrawerTab('appearance')}
            className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
          >
            المظهر والأداء
          </button>
          <button
            type="button"
            onClick={() => setDrawerTab('history')}
            className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
          >
            السجل والذاكرة
          </button>
        </nav>

        {/* Zone 3: Primary Action (PWA Install + Auth) */}
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton />
          {authReady &&
            (user ? (
              <button
                type="button"
                onClick={() => setDrawerTab('history')}
                aria-label="حساب المستخدم والسجل"
                className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-xs font-semibold text-cyan-200 hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {user.displayName?.split(' ')[0] || 'حسابي'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => signInWithGoogle().catch((e) => setErrorBanner(e.message))}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500 text-slate-950 text-xs font-bold hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>دخول Google</span>
              </button>
            ))}
        </div>
      </header>

      {/* Offline / Error Banner */}
      {(!isOnline || errorBanner) && (
        <div className="relative z-20 mx-auto mt-2 max-w-lg px-3">
          <div
            role="status"
            className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl border border-amber-500/40 bg-[#1a1508]/95 text-amber-200 text-xs"
          >
            <div className="flex items-center gap-2 min-w-0">
              {!isOnline && <WifiOff className="w-4 h-4 shrink-0" />}
              <span className="line-clamp-2 leading-relaxed">
                {!isOnline
                  ? 'وضع عدم الاتصال: المحادثة الذكية والبحث المباشر يحتاجان للإنترنت، بينما بياناتك المحفوظة محلياً متاحة.'
                  : errorBanner}
              </span>
            </div>
            {errorBanner && (
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                className="text-amber-300 hover:text-white font-bold shrink-0"
              >
                إغلاق
              </button>
            )}
          </div>
        </div>
      )}

      {/* Expandable Conversation Transcript Overlay (Top-aligned when toggled open, never blocks center when closed) */}
      {showTranscript && (
        <aside
          aria-label="سجل المحادثة الحالية"
          className="fixed z-30 top-16 left-3 right-3 sm:left-auto sm:right-5 sm:w-[400px] max-h-[48vh] flex flex-col rounded-2xl border border-slate-700/80 bg-[#0b1324]/95 shadow-2xl overflow-hidden select-text"
        >
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800">
            <span className="text-xs font-bold text-cyan-300">نص المحادثة</span>
            <button
              type="button"
              onClick={() => setShowTranscript(false)}
              className="text-xs text-slate-400 hover:text-white"
            >
              إخفاء
            </button>
          </div>
          <div className="flex-1 overflow-y-auto robo-scroll p-3 space-y-2.5">
            {messages.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-4">
                ابدأ بالتحدث أو الكتابة مع Robo Baby AI!
              </p>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`p-2.5 rounded-xl text-xs leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-cyan-500/15 border border-cyan-500/25 text-slate-100 mr-6'
                      : 'bg-slate-900/90 border border-slate-800 text-slate-200 ml-6'
                  }`}
                >
                  <div className="font-semibold text-[11px] text-slate-400 mb-1">
                    {msg.role === 'user' ? 'أنت' : 'Robo Baby AI'}
                  </div>
                  <p className="whitespace-pre-wrap">{msg.text}</p>
                  {msg.sources && msg.sources.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-slate-800 space-y-1">
                      <div className="text-[11px] font-semibold text-cyan-300">
                        مصادر البحث:
                      </div>
                      {msg.sources.map((src) => (
                        <a
                          key={src.url}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1 text-[11px] text-sky-300 hover:underline truncate"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span className="truncate">{src.title}</span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
            <div ref={transcriptEndRef} />
          </div>
        </aside>
      )}

      {/* Collapsible Unified Bottom Control Dock (Zero Viewport Occlusion) */}
      <div
        className={`fixed z-30 bottom-3 left-1/2 -translate-x-1/2 w-[94vw] max-w-[920px] transition-transform duration-200 ${
          dockCollapsed ? 'translate-y-[calc(100%-36px)]' : 'translate-y-0'
        }`}
      >
        {/* Collapse/Expand Handle */}
        <div className="flex justify-center mb-1">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            aria-label={dockCollapsed ? 'إظهار لوحة التحكم' : 'إخفاء لوحة التحكم'}
            className="flex items-center gap-1.5 px-3 py-1 rounded-t-lg border border-b-0 border-slate-700/80 bg-[#0b1324]/95 text-[11px] font-semibold text-slate-300 hover:text-cyan-300"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>إظهار التحكم</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>إخفاء التحكم</span>
              </>
            )}
          </button>
        </div>

        {/* Main Dock Surface (Solid/RGBA, zero backdrop-filter over WebGL) */}
        <div className="rounded-2xl border border-slate-700/80 bg-[#0b1324]/95 p-3 sm:p-3.5 shadow-2xl space-y-2.5">
          {/* Latest Response Strip + Sources */}
          {lastAssistantMessage && (
            <div className="flex items-start justify-between gap-3 px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-800/80 select-text">
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-xs sm:text-sm text-slate-100 line-clamp-2 leading-relaxed">
                  {lastAssistantMessage.text}
                </p>
                {lastAssistantMessage.sources.length > 0 && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-cyan-300">
                    {lastAssistantMessage.sources.slice(0, 3).map((src) => (
                      <a
                        key={src.url}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 hover:underline max-w-[200px] truncate"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span className="truncate">{src.title}</span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowTranscript((v) => !v)}
                className="text-[11px] font-semibold text-cyan-300 hover:text-cyan-200 whitespace-nowrap shrink-0"
              >
                {showTranscript ? 'إغلاق السجل' : 'عرض المحادثة'}
              </button>
            </div>
          )}

          {/* Input & Primary Voice Controls */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              processUserMessage(inputText, false, false);
            }}
            className="flex items-center gap-2"
          >
            {/* Mic Button (Turn-based / Continuous VAD) */}
            <button
              type="button"
              onClick={audioEngine.startRecording}
              disabled={audioEngine.isTranscribing}
              aria-label={
                audioEngine.isRecording ? 'إيقاف التسجيل' : 'تحدث بالميكروفون'
              }
              className={`p-2.5 sm:px-3.5 sm:py-2.5 rounded-xl font-semibold text-xs flex items-center gap-1.5 transition-colors shrink-0 ${
                audioEngine.isRecording
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-800 text-cyan-300 hover:bg-slate-700'
              }`}
            >
              <Mic className="w-4 h-4" />
              <span className="hidden sm:inline">
                {audioEngine.isTranscribing
                  ? 'جاري الفهم...'
                  : audioEngine.isRecording
                    ? 'يستمع...'
                    : 'تحدث'}
              </span>
            </button>

            {/* Real-Time Gemini Live Streaming Button */}
            <button
              type="button"
              onClick={audioEngine.startLiveSession}
              disabled={audioEngine.isLiveConnecting}
              aria-label={
                audioEngine.isLiveConnected
                  ? 'إنهاء البث الصوتي المباشر'
                  : 'بدء محادثة صوتية مباشرة Live'
              }
              className={`p-2.5 sm:px-3 rounded-xl font-semibold text-xs flex items-center gap-1.5 transition-colors shrink-0 ${
                audioEngine.isLiveConnected
                  ? 'bg-rose-500 text-white'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <Radio className="w-4 h-4" />
              <span className="hidden md:inline">
                {audioEngine.isLiveConnecting
                  ? 'جاري الربط...'
                  : audioEngine.isLiveConnected
                    ? 'مباشر Live'
                    : 'Live'}
              </span>
            </button>

            {/* Mute Mic during Live */}
            {audioEngine.isLiveConnected && (
              <button
                type="button"
                onClick={() => audioEngine.setMicMuted(!audioEngine.micMuted)}
                aria-label={audioEngine.micMuted ? 'إلغاء كتم الميكروفون' : 'كتم الميكروفون'}
                className={`p-2.5 rounded-xl text-xs shrink-0 ${
                  audioEngine.micMuted
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800 text-slate-200'
                }`}
              >
                {audioEngine.micMuted ? (
                  <MicOff className="w-4 h-4" />
                ) : (
                  <Mic className="w-4 h-4" />
                )}
              </button>
            )}

            {/* Text Input */}
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="اكتب سؤالك، أو قل: امشِ، ارقص، ابحث عن..."
              aria-label="اكتب رسالة أو أمراً للروبوت"
              className="flex-1 min-w-0 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />

            {/* Web Search Button */}
            <button
              type="button"
              onClick={() => processUserMessage(inputText, true, false)}
              disabled={!inputText.trim() || isSending}
              aria-label="بحث مباشر في الإنترنت"
              title="بحث مباشر في الإنترنت"
              className="p-2.5 rounded-xl border border-slate-700 bg-slate-800 text-sky-300 hover:bg-slate-700 disabled:opacity-40 transition-colors shrink-0"
            >
              <Search className="w-4 h-4" />
            </button>

            {/* Interrupt Speech Button */}
            {audioEngine.isSpeaking ? (
              <button
                type="button"
                onClick={audioEngine.stopSpeaking}
                aria-label="مقاطعة وإيقاف صوت الروبوت"
                className="p-2.5 sm:px-3.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs flex items-center gap-1.5 hover:bg-amber-400 transition-colors shrink-0"
              >
                <Square className="w-4 h-4" />
                <span className="hidden sm:inline">إيقاف</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!inputText.trim() || isSending}
                aria-label="إرسال"
                className="p-2.5 sm:px-4 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs flex items-center gap-1.5 hover:bg-cyan-400 disabled:opacity-40 transition-colors shrink-0"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">{isSending ? 'يفكر...' : 'إرسال'}</span>
              </button>
            )}
          </form>

          {/* Compact Action Toolbar (Accessible on Mobile & Desktop without horizontal clipping) */}
          <div className="flex flex-wrap items-center justify-center sm:justify-between gap-1.5 sm:gap-2 pt-1.5 border-t border-slate-800/80 text-[11px] sm:text-xs text-slate-300">
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <button
                type="button"
                onClick={() => setDrawerTab('voices')}
                className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 whitespace-nowrap"
              >
                <Volume2 className="w-3.5 h-3.5 text-cyan-400" />
                <span>{currentVoiceLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('voices')}
                className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 whitespace-nowrap"
              >
                <Globe className="w-3.5 h-3.5 text-cyan-400" />
                <span>{currentDialectLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('animations')}
                className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 whitespace-nowrap"
              >
                <Activity className="w-3.5 h-3.5 text-cyan-400" />
                <span>حركة: {currentAnimLabel}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowTranscript((v) => !v)}
                aria-label="عرض سجل المحادثة الحالية"
                className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 whitespace-nowrap"
              >
                <MessageSquare className="w-3.5 h-3.5 text-cyan-400" />
                <span>المحادثة ({messages.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('appearance')}
                aria-label="إعدادات الشخصية والأداء"
                className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 whitespace-nowrap"
              >
                <Palette className="w-3.5 h-3.5 text-cyan-400" />
                <span>المظهر</span>
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('history')}
                aria-label="سجل المحادثات والذاكرة"
                className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 whitespace-nowrap"
              >
                <History className="w-3.5 h-3.5 text-cyan-400" />
                <span>الذاكرة</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Settings / Controls Drawer */}
      <ControlDrawer
        activeTab={drawerTab}
        onClose={() => setDrawerTab(null)}
        onTabChange={setDrawerTab}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        currentAnimation={animation}
        onTriggerAnimation={handleTriggerAnimation}
        onPreviewVoice={handlePreviewVoice}
        onExportGLB={exportGLBFn}
        user={user}
        saveMemory={saveMemory}
        onToggleSaveMemory={handleToggleSaveMemory}
        onSignIn={() => signInWithGoogle().catch((e) => setErrorBanner(e.message))}
        onSignOut={() => logOut().catch((e) => setErrorBanner(e.message))}
        conversations={conversations}
        activeConvId={activeConvId}
        onSelectConversation={handleSelectConversation}
        onNewConversation={handleNewConversation}
        onDeleteConversation={handleDeleteConversation}
        onClearAllMemory={handleClearAllMemory}
        messages={messages}
      />
    </div>
  );
}
