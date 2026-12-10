import { useCallback, useEffect, useRef, useState } from 'react';
import { LANGUAGES_CATALOG } from '../shared/catalog';
import type {
  AnimationState,
  EmotionState,
  UserSettings,
  VoiceId,
} from '../shared/types';

interface UseAudioEngineOptions {
  settings: UserSettings;
  onUserTranscript: (text: string) => Promise<void> | void;
  onLiveModelTranscript?: (text: string, isFinal?: boolean) => void;
  onLiveAnimation?: (animation: AnimationState, emotion: EmotionState) => void;
  onError?: (message: string) => void;
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function pcmFloat32ToBase64(float32: Float32Array): string {
  const pcm16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(pcm16.buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function useAudioEngine({
  settings,
  onUserTranscript,
  onLiveModelTranscript,
  onLiveAnimation,
  onError,
}: UseAudioEngineOptions) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isLiveConnected, setIsLiveConnected] = useState(false);
  const [isLiveConnecting, setIsLiveConnecting] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [analyserNode, setAnalyserNode] = useState<AnalyserNode | null>(null);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const micMutedRef = useRef(micMuted);
  micMutedRef.current = micMuted;
  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;
  const onUserTranscriptRef = useRef(onUserTranscript);
  onUserTranscriptRef.current = onUserTranscript;
  const onLiveModelTranscriptRef = useRef(onLiveModelTranscript);
  onLiveModelTranscriptRef.current = onLiveModelTranscript;
  const onLiveAnimationRef = useRef(onLiveAnimation);
  onLiveAnimationRef.current = onLiveAnimation;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const activeSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const speechSeqRef = useRef(0);
  const ttsCacheRef = useRef<Map<string, string>>(new Map());

  // Turn-based Mic Recording refs
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const vadRafRef = useRef<number>(0);

  // Live API WebSocket refs
  const liveWsRef = useRef<WebSocket | null>(null);
  const liveInputCtxRef = useRef<AudioContext | null>(null);
  const liveOutputCtxRef = useRef<AudioContext | null>(null);
  const liveOutputAnalyserRef = useRef<AnalyserNode | null>(null);
  const liveStreamRef = useRef<MediaStream | null>(null);
  const liveProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const liveSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef(0);
  const liveOutputTextBufRef = useRef('');
  const liveInputTextBufRef = useRef('');

  const ensurePlaybackAudioContext = useCallback(async () => {
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.72;
      analyser.connect(ctx.destination);
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      setAnalyserNode(analyser);
    }
    if (audioCtxRef.current.state === 'suspended') {
      await audioCtxRef.current.resume().catch(() => {});
    }
    return { ctx: audioCtxRef.current, analyser: analyserRef.current! };
  }, []);

  // Call synchronously on user tap/submit so mobile Safari/Chrome unlocks audio before async fetches
  const primeAudio = useCallback(() => {
    void ensurePlaybackAudioContext();
  }, [ensurePlaybackAudioContext]);

  const stopSpeaking = useCallback(() => {
    speechSeqRef.current += 1;
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    if (activeSourceRef.current) {
      try {
        activeSourceRef.current.onended = null;
        activeSourceRef.current.stop();
        activeSourceRef.current.disconnect();
      } catch {
        // Ignore already stopped
      }
      activeSourceRef.current = null;
    }
    for (const s of liveSourcesRef.current) {
      try {
        s.stop();
        s.disconnect();
      } catch {
        // Ignore
      }
    }
    liveSourcesRef.current.clear();
    if (liveOutputCtxRef.current) {
      nextStartTimeRef.current = liveOutputCtxRef.current.currentTime;
    }
    setIsSpeaking(false);
    setSpeakingMessageId(null);
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      if (next) {
        stopSpeaking();
      }
      return next;
    });
  }, [stopSpeaking]);

  const speakText = useCallback(
    async (
      text: string,
      overrideVoiceId?: VoiceId,
      emotion: EmotionState = 'neutral',
      messageId?: string,
      ignoreMute = false
    ): Promise<void> => {
      const clean = text.trim();
      if (!clean) return;
      if (isMutedRef.current && !ignoreMute) return;

      stopSpeaking();
      const seq = ++speechSeqRef.current;
      const controller = new AbortController();
      ttsAbortRef.current = controller;

      try {
        const currentSettings = settingsRef.current;
        const activeVoice = overrideVoiceId ?? currentSettings.voiceId;
        const cacheKey = `${activeVoice}:${emotion}:${clean}`;
        let audioBase64 = ttsCacheRef.current.get(cacheKey);

        if (!audioBase64) {
          const res = await fetch('/api/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              text: clean,
              voiceId: activeVoice,
              emotion,
            }),
          });

          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.error || 'فشل توليد الصوت');
          }

          const data = (await res.json()) as { audioBase64?: string };
          if (!data.audioBase64) return;
          audioBase64 = data.audioBase64;
          if (ttsCacheRef.current.size > 24) {
            const firstKey = ttsCacheRef.current.keys().next().value;
            if (firstKey) ttsCacheRef.current.delete(firstKey);
          }
          ttsCacheRef.current.set(cacheKey, audioBase64);
        }

        if (controller.signal.aborted || seq !== speechSeqRef.current) return;
        if (isMutedRef.current && !ignoreMute) return;

        const { ctx, analyser } = await ensurePlaybackAudioContext();
        if (controller.signal.aborted || seq !== speechSeqRef.current) return;

        const wavBytes = base64ToUint8Array(audioBase64);
        const wavBuffer = new ArrayBuffer(wavBytes.byteLength);
        new Uint8Array(wavBuffer).set(wavBytes);
        const audioBuffer = await ctx.decodeAudioData(wavBuffer);

        if (controller.signal.aborted || seq !== speechSeqRef.current) return;

        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        source.playbackRate.value = Math.min(
          1.8,
          Math.max(0.6, currentSettings.speechRate)
        );
        source.detune.value = (currentSettings.speechPitch - 1) * 700;
        source.connect(analyser);
        activeSourceRef.current = source;
        setAnalyserNode(analyser);
        setIsSpeaking(true);
        setSpeakingMessageId(messageId ?? null);

        await new Promise<void>((resolve) => {
          source.onended = () => {
            if (activeSourceRef.current === source) {
              activeSourceRef.current = null;
              setIsSpeaking(false);
              setSpeakingMessageId(null);
            }
            resolve();
          };
          source.start(0);
        });
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        setIsSpeaking(false);
        setSpeakingMessageId(null);
        onErrorRef.current?.(
          err instanceof Error ? err.message : 'تعذر تشغيل الصوت.'
        );
      }
    },
    [ensurePlaybackAudioContext, stopSpeaking]
  );

  const stopRecording = useCallback(() => {
    cancelAnimationFrame(vadRafRef.current);
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== 'inactive'
    ) {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
    if (mediaStreamRef.current) {
      for (const t of mediaStreamRef.current.getTracks()) t.stop();
      mediaStreamRef.current = null;
    }
    setIsRecording(false);
  }, []);

  const startRecording = useCallback(async () => {
    if (isRecording || isTranscribing) {
      stopRecording();
      return;
    }

    // Interrupt Robo Baby immediately when user starts speaking
    stopSpeaking();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : 'audio/mp4';

      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;
      const chunks: Blob[] = [];

      // VAD silence detector for hands-free continuous conversation
      const vadCtx = new AudioContext();
      const vadSource = vadCtx.createMediaStreamSource(stream);
      const vadAnalyser = vadCtx.createAnalyser();
      vadAnalyser.fftSize = 512;
      vadSource.connect(vadAnalyser);
      const vadBins = new Uint8Array(vadAnalyser.fftSize);
      let heardSpeech = false;
      let silenceStart = performance.now();
      const startedAt = performance.now();

      const monitorVad = () => {
        if (!mediaStreamRef.current || recorder.state !== 'recording') return;
        vadAnalyser.getByteTimeDomainData(vadBins);
        let peak = 0;
        for (let i = 0; i < vadBins.length; i++) {
          const v = Math.abs(vadBins[i] - 128);
          if (v > peak) peak = v;
        }
        const now = performance.now();
        if (peak > 12) {
          heardSpeech = true;
          silenceStart = now;
        } else if (
          settingsRef.current.continuousMode &&
          heardSpeech &&
          now - silenceStart > 1350 &&
          now - startedAt > 900
        ) {
          stopRecording();
          return;
        } else if (now - startedAt > 20000) {
          stopRecording();
          return;
        }
        vadRafRef.current = requestAnimationFrame(monitorVad);
      };

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = async () => {
        cancelAnimationFrame(vadRafRef.current);
        vadCtx.close().catch(() => {});
        for (const t of stream.getTracks()) t.stop();
        mediaStreamRef.current = null;
        setIsRecording(false);

        if (chunks.length === 0) return;
        const blob = new Blob(chunks, { type: mimeType });
        if (blob.size < 800) return;

        setIsTranscribing(true);
        try {
          const buffer = await blob.arrayBuffer();
          const bytes = new Uint8Array(buffer);
          let binary = '';
          for (let i = 0; i < bytes.length; i++) {
            binary += String.fromCharCode(bytes[i]);
          }
          const audioBase64 = btoa(binary);
          const langOpt = LANGUAGES_CATALOG.find(
            (l) => l.id === settingsRef.current.language
          );

          const res = await fetch('/api/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64,
              mimeType: mimeType.split(';')[0],
              languageHint:
                settingsRef.current.autoDetectLang
                  ? 'auto'
                  : langOpt?.bcp47 ?? 'auto',
            }),
          });

          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.error || 'فشل تحويل الصوت إلى نص');
          }

          const { transcript } = (await res.json()) as { transcript?: string };
          if (transcript && transcript.trim()) {
            await onUserTranscriptRef.current(transcript.trim());
          }
        } catch (err) {
          onErrorRef.current?.(
            err instanceof Error ? err.message : 'تعذر فهم الصوت.'
          );
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.start(250);
      setIsRecording(true);
      vadRafRef.current = requestAnimationFrame(monitorVad);
    } catch (err) {
      setIsRecording(false);
      onErrorRef.current?.(
        err instanceof Error
          ? 'يرجى السماح بالوصول إلى الميكروفون للتحدث مع Robo Baby AI.'
          : 'تعذر تشغيل الميكروفون.'
      );
    }
  }, [isRecording, isTranscribing, stopRecording, stopSpeaking]);

  const stopLiveSession = useCallback(() => {
    if (liveProcessorRef.current) {
      liveProcessorRef.current.disconnect();
      liveProcessorRef.current = null;
    }
    if (liveStreamRef.current) {
      for (const t of liveStreamRef.current.getTracks()) t.stop();
      liveStreamRef.current = null;
    }
    if (liveInputCtxRef.current) {
      liveInputCtxRef.current.close().catch(() => {});
      liveInputCtxRef.current = null;
    }
    if (liveOutputCtxRef.current) {
      liveOutputCtxRef.current.close().catch(() => {});
      liveOutputCtxRef.current = null;
    }
    if (liveWsRef.current) {
      liveWsRef.current.close();
      liveWsRef.current = null;
    }
    liveSourcesRef.current.clear();
    setIsLiveConnected(false);
    setIsLiveConnecting(false);
    setIsSpeaking(false);
    if (analyserRef.current) {
      setAnalyserNode(analyserRef.current);
    }
  }, []);

  const startLiveSession = useCallback(async () => {
    if (isLiveConnected || isLiveConnecting) {
      stopLiveSession();
      return;
    }

    stopSpeaking();
    stopRecording();
    setIsLiveConnecting(true);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      liveStreamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      await inputCtx.resume();
      await outputCtx.resume();

      const outAnalyser = outputCtx.createAnalyser();
      outAnalyser.fftSize = 128;
      outAnalyser.smoothingTimeConstant = 0.72;
      outAnalyser.connect(outputCtx.destination);

      liveInputCtxRef.current = inputCtx;
      liveOutputCtxRef.current = outputCtx;
      liveOutputAnalyserRef.current = outAnalyser;
      nextStartTimeRef.current = outputCtx.currentTime;
      setAnalyserNode(outAnalyser);

      const wsProto = window.location.protocol === 'https:' ? 'wss' : 'ws';
      const params = new URLSearchParams({
        voiceId: settingsRef.current.voiceId,
        dialect: settingsRef.current.dialect,
        language: settingsRef.current.language,
      });
      const ws = new WebSocket(`${wsProto}://${window.location.host}/api/live?${params.toString()}`);
      liveWsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            ready?: boolean;
            audio?: string;
            inputTranscript?: string;
            outputTranscript?: string;
            interrupted?: boolean;
            turnComplete?: boolean;
            animation?: AnimationState;
            emotion?: EmotionState;
            error?: string;
          };

          if (msg.ready) {
            setIsLiveConnecting(false);
            setIsLiveConnected(true);
          }

          if (msg.error) {
            onErrorRef.current?.(msg.error);
          }

          if (msg.interrupted) {
            for (const src of liveSourcesRef.current) {
              try {
                src.stop();
                src.disconnect();
              } catch {
                // Ignore
              }
            }
            liveSourcesRef.current.clear();
            nextStartTimeRef.current = outputCtx.currentTime;
            setIsSpeaking(false);
          }

          if (msg.inputTranscript) {
            liveInputTextBufRef.current += msg.inputTranscript;
          }
          if (msg.outputTranscript) {
            liveOutputTextBufRef.current += msg.outputTranscript;
            onLiveModelTranscriptRef.current?.(liveOutputTextBufRef.current, false);
          }
          if (msg.turnComplete) {
            if (liveOutputTextBufRef.current.trim()) {
              onLiveModelTranscriptRef.current?.(liveOutputTextBufRef.current.trim(), true);
            }
            liveOutputTextBufRef.current = '';
            liveInputTextBufRef.current = '';
          }

          if (msg.animation) {
            onLiveAnimationRef.current?.(
              msg.animation,
              msg.emotion ?? 'happy'
            );
          }

          if (msg.audio) {
            const bytes = base64ToUint8Array(msg.audio);
            const pcm16 = new Int16Array(bytes.buffer);
            const float32 = new Float32Array(pcm16.length);
            for (let i = 0; i < pcm16.length; i++) {
              float32[i] = pcm16[i] / 32768;
            }
            const audioBuf = outputCtx.createBuffer(1, float32.length, 24000);
            audioBuf.getChannelData(0).set(float32);

            const src = outputCtx.createBufferSource();
            src.buffer = audioBuf;
            src.playbackRate.value = Math.min(
              1.6,
              Math.max(0.7, settingsRef.current.speechRate)
            );
            src.connect(outAnalyser);

            const startAt = Math.max(outputCtx.currentTime, nextStartTimeRef.current);
            nextStartTimeRef.current = startAt + audioBuf.duration / src.playbackRate.value;
            liveSourcesRef.current.add(src);
            setIsSpeaking(true);
            src.onended = () => {
              liveSourcesRef.current.delete(src);
              if (liveSourcesRef.current.size === 0) {
                setIsSpeaking(false);
              }
            };
            src.start(startAt);
          }
        } catch (err) {
          console.error('Live WS message error:', err);
        }
      };

      ws.onclose = () => {
        setIsLiveConnected(false);
        setIsLiveConnecting(false);
      };

      ws.onerror = () => {
        onErrorRef.current?.('تعذر الاتصال بجلسة المحادثة الصوتية المباشرة.');
        stopLiveSession();
      };

      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      liveProcessorRef.current = processor;
      source.connect(processor);
      processor.connect(inputCtx.destination);

      processor.onaudioprocess = (e) => {
        if (micMutedRef.current) return;
        if (ws.readyState !== WebSocket.OPEN) return;
        const float32 = e.inputBuffer.getChannelData(0);
        const b64 = pcmFloat32ToBase64(float32);
        ws.send(JSON.stringify({ audio: b64 }));
      };
    } catch (err) {
      setIsLiveConnecting(false);
      onErrorRef.current?.(
        err instanceof Error
          ? err.message
          : 'يرجى السماح باستخدام الميكروفون للمحادثة المباشرة.'
      );
      stopLiveSession();
    }
  }, [isLiveConnected, isLiveConnecting, stopLiveSession, stopRecording, stopSpeaking]);

  useEffect(() => {
    return () => {
      stopSpeaking();
      stopRecording();
      stopLiveSession();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [stopLiveSession, stopRecording, stopSpeaking]);

  return {
    isSpeaking,
    speakingMessageId,
    isRecording,
    isTranscribing,
    isLiveConnected,
    isLiveConnecting,
    micMuted,
    setMicMuted,
    isMuted,
    toggleMute,
    primeAudio,
    analyserNode,
    speakText,
    stopSpeaking,
    startRecording,
    stopRecording,
    startLiveSession,
    stopLiveSession,
  };
}
