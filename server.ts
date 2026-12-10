import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import {
  GoogleGenAI,
  Modality,
  ThinkingLevel,
  Type,
  type FunctionDeclaration,
  type LiveServerMessage,
} from '@google/genai';
import {
  ARABIC_DIALECTS,
  LANGUAGES_CATALOG,
  getVoicePreset,
} from './src/shared/catalog.ts';
import { shouldTriggerWebSearch } from './src/shared/commands.ts';
import type {
  AnimationState,
  ArabicDialectId,
  EmotionState,
  LanguageId,
  SearchSource,
  VoiceId,
} from './src/shared/types.ts';

const PORT = Number(process.env.PORT || 3000);
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

const ai = new GoogleGenAI({
  apiKey: GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Dedicated v1beta clients for Gemini 3.8 TTS and Gemini 4 Live API
const ttsAi = new GoogleGenAI({
  apiKey: GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const liveAi = new GoogleGenAI({
  apiKey: GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const VALID_ANIMATIONS = new Set<AnimationState>([
  'idle',
  'walking',
  'running',
  'sitting',
  'standing',
  'dancing',
  'waving',
  'laughing',
  'thinking',
  'listening',
  'talking',
  'searching',
  'sleeping',
  'happy',
  'sad',
  'surprised',
  'error',
]);

const VALID_EMOTIONS = new Set<EmotionState>([
  'neutral',
  'happy',
  'laughing',
  'thinking',
  'listening',
  'talking',
  'searching',
  'sleeping',
  'sad',
  'surprised',
  'error',
]);

function buildSystemInstruction(
  language: LanguageId,
  dialect: ArabicDialectId,
  autoDetectLang: boolean,
  usedSearch: boolean,
  hasImage: boolean
): string {
  const dialectInfo =
    ARABIC_DIALECTS.find((d) => d.id === dialect) ?? ARABIC_DIALECTS[0];
  const langInfo =
    LANGUAGES_CATALOG.find((l) => l.id === language) ?? LANGUAGES_CATALOG[0];

  const langDirective =
    autoDetectLang || language === 'auto'
      ? 'Automatically detect the user’s language and reply in that exact language.'
      : `Reply in ${langInfo.labelEn} (${langInfo.labelAr}).`;

  const dialectDirective =
    language === 'en' || language === 'fr' || language === 'es' || language === 'de'
      ? ''
      : `Arabic Dialect Rule: ${dialectInfo.promptHint} If the user speaks a specific Yemeni sub-dialect (Sanaani / Adeni / Taizi), Saudi, Egyptian, Gulf, Levantine, Iraqi, or Moroccan dialect, mirror their exact dialect naturally and respectfully.`;

  const searchDirective = usedSearch
    ? 'Live Web Search Grounding IS ACTIVE for this request. Summarize real search findings clearly and concisely, explicitly distinguish confirmed facts found in sources from unconfirmed or uncertain claims, and NEVER invent URLs or facts.'
    : 'No live web search was invoked for this turn; answer directly from your deep knowledge and never claim you browsed the live web if you did not.';

  const imageDirective = hasImage
    ? 'The user attached an image. Analyze the visual details accurately, describe what matters, and answer their question directly based on what is actually visible in the image.'
    : '';

  return [
    'You are the intelligent 3D AI Anime Boy Companion in Robo Baby AI — a warm, sharp, charismatic, and genuinely helpful personal companion living on screen.',
    'Style & Intelligence Rules:',
    '- Answer directly and insightfully with varied, natural phrasing (NEVER repeat generic canned greetings on every turn).',
    '- Remember full conversation context, explain science/tech/coding clearly, help with writing/translation/brainstorming, and keep spoken-friendly clarity.',
    langDirective,
    dialectDirective,
    searchDirective,
    imageDirective,
    'At the very end of your response, on a new line, output strictly one metadata tag in this exact format so the 3D Anime Boy character animates and expresses his face accurately:',
    '[ROBO_META:{"animation":"talking","emotion":"happy","detectedLanguage":"ar","detectedDialect":"auto"}]',
    'Allowed animations: idle, walking, running, sitting, standing, dancing, waving, laughing, thinking, listening, talking, searching, sleeping, happy, sad, surprised, error.',
    'Allowed emotions: neutral, happy, laughing, thinking, listening, talking, searching, sleeping, sad, surprised, error.',
  ]
    .filter(Boolean)
    .join('\n');
}

function extractMetaAndCleanReply(rawText: string): {
  reply: string;
  animation: AnimationState;
  emotion: EmotionState;
  detectedLanguage?: string;
  detectedDialect?: string;
} {
  const match = rawText.match(/\[ROBO_META:(\{[\s\S]*?\})\]\s*$/);
  let reply = rawText;
  let animation: AnimationState = 'talking';
  let emotion: EmotionState = 'happy';
  let detectedLanguage: string | undefined;
  let detectedDialect: string | undefined;

  if (match) {
    reply = rawText.slice(0, match.index).trim();
    try {
      const parsed = JSON.parse(match[1]) as {
        animation?: string;
        emotion?: string;
        detectedLanguage?: string;
        detectedDialect?: string;
      };
      if (parsed.animation && VALID_ANIMATIONS.has(parsed.animation as AnimationState)) {
        animation = parsed.animation as AnimationState;
      }
      if (parsed.emotion && VALID_EMOTIONS.has(parsed.emotion as EmotionState)) {
        emotion = parsed.emotion as EmotionState;
      }
      detectedLanguage = parsed.detectedLanguage;
      detectedDialect = parsed.detectedDialect;
    } catch {
      // Fallback to defaults if JSON tag was malformed
    }
  }

  return { reply: reply.trim(), animation, emotion, detectedLanguage, detectedDialect };
}

function formatGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  let code = 500;
  let innerMsg = raw;

  try {
    const parsed = JSON.parse(raw) as { error?: { code?: number; message?: string } };
    if (parsed?.error?.code) code = parsed.error.code;
    if (parsed?.error?.message) innerMsg = parsed.error.message;
  } catch {
    const match = raw.match(/\b(400|403|404|429|503)\b/);
    if (match) code = Number(match[1]);
  }

  if (code === 429 || /RESOURCE_EXHAUSTED|quota/i.test(innerMsg)) {
    return {
      status: 429,
      message:
        'تم الوصول إلى الحد المؤقت لطلبات الذكاء الاصطناعي (Quota). يمكنك المحاولة بعد قليل أو استخدام مفتاح حساب مدفوع من إعدادات Secrets.',
    };
  }
  if (code === 503 || /UNAVAILABLE|high demand/i.test(innerMsg)) {
    return {
      status: 503,
      message: 'الخدمة تشهد ضغطاً مؤقتاً الآن. يرجى إعادة المحاولة خلال ثوانٍ.',
    };
  }
  if (code === 403 || code === 400 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(innerMsg)) {
    return {
      status: code,
      message: 'تعذر التحقق من مفتاح الخدمة في إعدادات الخادم (Settings > Secrets).',
    };
  }

  return {
    status: code >= 400 && code < 600 ? code : 500,
    message: 'تعذر إتمام الطلب حالياً. حاول مرة أخرى.',
  };
}

function isRetryableUpstreamError(error: unknown): boolean {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  return /\b(429|503)\b|RESOURCE_EXHAUSTED|UNAVAILABLE|high demand/i.test(raw);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, hasApiKey: Boolean(GEMINI_API_KEY) });
  });

  // 1. AI Chat + Multimodal Image Analysis + Real Google Search Grounding
  app.post('/api/chat', async (req, res) => {
    try {
      if (!GEMINI_API_KEY) {
        res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
        return;
      }

      const {
        message = '',
        history = [],
        language = 'auto',
        dialect = 'auto',
        autoDetectLang = true,
        forceSearch = false,
        image,
      } = req.body as {
        message?: string;
        history?: Array<{ role: 'user' | 'assistant'; text: string }>;
        language?: LanguageId;
        dialect?: ArabicDialectId;
        autoDetectLang?: boolean;
        forceSearch?: boolean;
        image?: { data?: string; mimeType?: string } | null;
      };

      const trimmedMessage = typeof message === 'string' ? message.trim() : '';
      const hasValidImage = Boolean(
        image &&
          typeof image.data === 'string' &&
          image.data.length > 0 &&
          typeof image.mimeType === 'string' &&
          /^image\/(png|jpeg|jpg|webp|gif)$/i.test(image.mimeType)
      );

      if (!trimmedMessage && !hasValidImage) {
        res.status(400).json({ error: 'Message text or image is required.' });
        return;
      }

      const useSearch = Boolean(forceSearch) || shouldTriggerWebSearch(trimmedMessage);
      const systemInstruction = buildSystemInstruction(
        language,
        dialect,
        autoDetectLang,
        useSearch,
        hasValidImage
      );

      const userParts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      > = [];
      if (hasValidImage && image?.data && image.mimeType) {
        userParts.push({
          inlineData: {
            mimeType: image.mimeType,
            data: image.data,
          },
        });
      }
      userParts.push({
        text: trimmedMessage || 'حلل هذه الصورة واشرح محتواها بوضوح.',
      });

      const contents = [
        ...history.slice(-14).map((item) => ({
          role: item.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: item.text }],
        })),
        { role: 'user', parts: userParts },
      ];

      let response;
      try {
        response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            ...(useSearch ? { tools: [{ googleSearch: {} }] } : {}),
          },
        });
      } catch (primaryErr) {
        if (!isRetryableUpstreamError(primaryErr)) {
          throw primaryErr;
        }
        await new Promise((r) => setTimeout(r, 450));
        try {
          response = await ai.models.generateContent({
            model: 'gemini-3.5-flash-lite',
            contents,
            config: {
              systemInstruction,
              ...(useSearch ? { tools: [{ googleSearch: {} }] } : {}),
            },
          });
        } catch (fallbackErr) {
          throw fallbackErr;
        }
      }

      const rawText = response.text ?? '';
      const parsed = extractMetaAndCleanReply(rawText);

      // Extract authentic Google Search Grounding URLs
      const chunks =
        response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const seenUrls = new Set<string>();
      const sources: SearchSource[] = [];
      for (const chunk of chunks) {
        const uri = chunk.web?.uri;
        const title = chunk.web?.title || uri;
        if (uri && /^https?:\/\//i.test(uri) && !seenUrls.has(uri)) {
          seenUrls.add(uri);
          sources.push({ title: title ?? uri, url: uri });
        }
      }

      res.json({
        reply: parsed.reply,
        animation: parsed.animation,
        emotion: parsed.emotion,
        detectedLanguage: parsed.detectedLanguage,
        detectedDialect: parsed.detectedDialect,
        sources: sources.slice(0, 8),
        usedSearch: useSearch || sources.length > 0,
      });
    } catch (error) {
      console.error('Chat API error:', error);
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 2. Real Multi-Voice Gemini 3.8 Text-to-Speech
  app.post('/api/tts', async (req, res) => {
    try {
      if (!GEMINI_API_KEY) {
        res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
        return;
      }

      const {
        text,
        voiceId = 'young_man',
        emotion = 'neutral',
      } = req.body as {
        text?: string;
        voiceId?: VoiceId;
        emotion?: EmotionState;
      };

      if (!text || typeof text !== 'string' || !text.trim()) {
        res.status(400).json({ error: 'Text is required for speech generation.' });
        return;
      }

      const preset = getVoicePreset(voiceId);
      const cleanText = text.replace(/\[ROBO_META:[\s\S]*?\]/g, '').trim().slice(0, 1200);
      const emotionStyle =
        emotion === 'laughing' || emotion === 'happy'
          ? ' Joyful, warm, smiling tone.'
          : emotion === 'sad'
            ? ' Gentle, soft, empathetic tone.'
            : emotion === 'surprised'
              ? ' Excited, amazed tone.'
              : '';

      const response = await ttsAi.models.generateContent({
        model: preset.ttsModel,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: cleanText,
                speechMetadata: {
                  style: `${preset.stylePrompt}${emotionStyle}`,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: preset.geminiVoiceName,
              },
            },
          },
        },
      });

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!base64Audio) {
        res.status(502).json({ error: 'TTS model returned no audio data.' });
        return;
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
        voiceName: preset.geminiVoiceName,
      });
    } catch (error) {
      console.error('TTS API error:', error);
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 3. Speech-to-Text Transcription (Multilingual & Arabic Dialects)
  app.post('/api/transcribe', async (req, res) => {
    try {
      if (!GEMINI_API_KEY) {
        res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
        return;
      }

      const { audioBase64, mimeType = 'audio/webm', languageHint = 'auto' } = req.body as {
        audioBase64?: string;
        mimeType?: string;
        languageHint?: string;
      };

      if (!audioBase64 || typeof audioBase64 !== 'string') {
        res.status(400).json({ error: 'audioBase64 is required.' });
        return;
      }

      const prompt =
        languageHint && languageHint !== 'auto'
          ? `Transcribe this spoken audio accurately in its original language/dialect (hint: ${languageHint}). Return ONLY the spoken transcript text without extra commentary.`
          : 'Transcribe this spoken audio accurately in its exact spoken language and dialect (including Arabic dialects such as Yemeni, Saudi, Egyptian, Gulf, Levantine, Iraqi, Moroccan, or English/other languages). Return ONLY the transcript text.';

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            { inlineData: { mimeType, data: audioBase64 } },
            { text: prompt },
          ],
        },
      });

      res.json({ transcript: (response.text ?? '').trim() });
    } catch (error) {
      console.error('Transcribe API error:', error);
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  const server = http.createServer(app);

  // 4. Real-Time Gemini Live API WebSocket Bridge (/api/live)
  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (request, socket, head) => {
    const pathname = new URL(request.url ?? '/', `http://${request.headers.host}`).pathname;
    if (pathname === '/api/live') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  wss.on('connection', async (clientWs: WebSocket, req) => {
    if (!GEMINI_API_KEY) {
      clientWs.send(JSON.stringify({ error: 'GEMINI_API_KEY is not configured.' }));
      clientWs.close();
      return;
    }

    const reqUrl = new URL(req.url ?? '/api/live', `http://${req.headers.host}`);
    const voiceId = (reqUrl.searchParams.get('voiceId') || 'young_man') as VoiceId;
    const dialect = (reqUrl.searchParams.get('dialect') || 'auto') as ArabicDialectId;
    const language = (reqUrl.searchParams.get('language') || 'auto') as LanguageId;
    const preset = getVoicePreset(voiceId);
    const dialectInfo = ARABIC_DIALECTS.find((d) => d.id === dialect) ?? ARABIC_DIALECTS[0];

    const triggerAnimationTool: FunctionDeclaration = {
      name: 'triggerRobotAnimation',
      description: 'Trigger a 3D movement or facial expression on the AI Anime Boy Companion.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          animation: {
            type: Type.STRING,
            description:
              'One of: idle, walking, running, sitting, standing, dancing, waving, laughing, thinking, listening, talking, searching, sleeping, happy, sad, surprised, error',
          },
          emotion: {
            type: Type.STRING,
            description:
              'One of: neutral, happy, laughing, thinking, listening, talking, searching, sleeping, sad, surprised, error',
          },
        },
        required: ['animation', 'emotion'],
      },
    };

    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    try {
      session = await liveAi.live.connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: preset.geminiVoiceName },
            },
          },
          tools: [{ functionDeclarations: [triggerAnimationTool] }],
          systemInstruction: [
            'You are the intelligent 3D AI Anime Boy Companion in Robo Baby AI — natural, warm, sharp, and expressive.',
            `Language preference: ${language}. Arabic Dialect preference: ${dialectInfo.promptHint}`,
            'Speak naturally with realistic human warmth and concise clarity. Call triggerRobotAnimation when the user asks you to move, dance, wave, sit, stand, sleep, laugh, search, or express an emotion.',
          ].join('\n'),
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            if (clientWs.readyState !== WebSocket.OPEN) return;
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              clientWs.send(
                JSON.stringify({ inputTranscript: content.inputTranscription.text })
              );
            }
            if (content?.outputTranscription?.text) {
              clientWs.send(
                JSON.stringify({ outputTranscript: content.outputTranscription.text })
              );
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
              }
            }
            if (content?.interrupted) {
              clientWs.send(JSON.stringify({ interrupted: true }));
            }
            if (content?.turnComplete) {
              clientWs.send(JSON.stringify({ turnComplete: true }));
            }
            for (const call of message.toolCall?.functionCalls ?? []) {
              if (call.name === 'triggerRobotAnimation') {
                const args = (call.args ?? {}) as {
                  animation?: string;
                  emotion?: string;
                };
                clientWs.send(
                  JSON.stringify({
                    animation: args.animation,
                    emotion: args.emotion,
                  })
                );
                session?.sendToolResponse({
                  functionResponses: [
                    {
                      id: call.id,
                      name: call.name,
                      response: { ok: true },
                    },
                  ],
                });
              }
            }
          },
          onerror: (err) => {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(
                JSON.stringify({
                  error: err instanceof Error ? err.message : 'Live session error',
                })
              );
            }
          },
        },
      });

      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ ready: true }));
      }
    } catch (err) {
      console.error('Live API connection error:', err);
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(
          JSON.stringify({
            error: err instanceof Error ? err.message : 'Failed to connect Live API.',
          })
        );
        clientWs.close();
      }
      return;
    }

    clientWs.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          audio?: string;
          text?: string;
        };
        if (msg.audio && session) {
          session.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.text && session) {
          session.sendRealtimeInput({ text: msg.text });
        }
      } catch (e) {
        console.error('Invalid Live WS message:', e);
      }
    });

    clientWs.on('close', () => {
      try {
        session?.close();
      } catch {
        // Ignore close errors
      }
    });
  });

  // Mount Vite middlewares in development, or serve static dist/ in production
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: false,
        ws: {
          server,
          path: '/vite-ws',
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Robo Baby AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
