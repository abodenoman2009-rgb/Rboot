import type {
  AnimationState,
  ArabicDialectId,
  LanguageId,
  OutfitId,
  UserSettings,
  VoiceId,
} from './types';

export interface VoicePreset {
  id: VoiceId;
  labelAr: string;
  labelEn: string;
  geminiVoiceName: string;
  ttsModel: 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts';
  stylePrompt: string;
  defaultPitch: number;
  defaultRate: number;
}

export const VOICE_PRESETS: VoicePreset[] = [
  {
    id: 'child_boy',
    labelAr: 'صوت طفل',
    labelEn: 'Child Boy',
    geminiVoiceName: 'Puck',
    ttsModel: 'gemini-3.8-flash-tts',
    stylePrompt:
      'Playful, cheerful, bright young boy robot child voice, curious and energetic with light youthful pitch.',
    defaultPitch: 1.24,
    defaultRate: 1.04,
  },
  {
    id: 'child_girl',
    labelAr: 'صوت طفلة',
    labelEn: 'Child Girl',
    geminiVoiceName: 'Leda',
    ttsModel: 'gemini-3.8-flash-tts',
    stylePrompt:
      'Sweet, bright, expressive young girl child voice, warm, curious, and friendly.',
    defaultPitch: 1.28,
    defaultRate: 1.03,
  },
  {
    id: 'young_man',
    labelAr: 'صوت شاب',
    labelEn: 'Young Man',
    geminiVoiceName: 'Zephyr',
    ttsModel: 'gemini-3.8-flash-lite-tts',
    stylePrompt:
      'Friendly, modern, upbeat young man voice, conversational and natural.',
    defaultPitch: 1.02,
    defaultRate: 1.0,
  },
  {
    id: 'adult_man',
    labelAr: 'صوت رجل',
    labelEn: 'Adult Man',
    geminiVoiceName: 'Fenrir',
    ttsModel: 'gemini-3.8-flash-lite-tts',
    stylePrompt:
      'Warm, calm, resonant adult male voice, steady and reassuring.',
    defaultPitch: 0.9,
    defaultRate: 0.98,
  },
  {
    id: 'adult_woman',
    labelAr: 'صوت امرأة',
    labelEn: 'Adult Woman',
    geminiVoiceName: 'Kore',
    ttsModel: 'gemini-3.8-flash-lite-tts',
    stylePrompt:
      'Clear, warm, natural adult woman voice, articulate and expressive.',
    defaultPitch: 1.05,
    defaultRate: 1.0,
  },
  {
    id: 'formal',
    labelAr: 'صوت رسمي',
    labelEn: 'Formal Voice',
    geminiVoiceName: 'Orus',
    ttsModel: 'gemini-3.8-flash-lite-tts',
    stylePrompt:
      'Crisp, composed, formal executive assistant voice with measured diction.',
    defaultPitch: 0.96,
    defaultRate: 0.96,
  },
  {
    id: 'radio',
    labelAr: 'صوت إذاعي',
    labelEn: 'Radio Broadcaster',
    geminiVoiceName: 'Charon',
    ttsModel: 'gemini-3.8-flash-tts',
    stylePrompt:
      'Rich, charismatic radio broadcaster and studio host voice, dramatic clarity and warm authority.',
    defaultPitch: 0.92,
    defaultRate: 0.98,
  },
];

export interface DialectOption {
  id: ArabicDialectId;
  labelAr: string;
  labelEn: string;
  promptHint: string;
}

export const ARABIC_DIALECTS: DialectOption[] = [
  {
    id: 'auto',
    labelAr: 'تلقائي (حسب لهجة المستخدم)',
    labelEn: 'Auto-Match Dialect',
    promptHint:
      'Detect the user’s exact Arabic dialect or language from their message and reply naturally in the exact same dialect (especially Yemeni Sanaani/Adeni/Taizi, Saudi, Egyptian, Gulf, Levantine, Iraqi, or Moroccan).',
  },
  {
    id: 'yemeni_general',
    labelAr: 'اليمنية (عام)',
    labelEn: 'Yemeni',
    promptHint:
      'Reply in warm, natural Yemeni Arabic (استخدم مفردات يمنية أصيلة مثل: حياك الله، كيف حالك، ما شي، تمام قوي، اشتي، خلاص).',
  },
  {
    id: 'yemeni_sanaani',
    labelAr: 'اليمنية الصنعانية',
    labelEn: 'Yemeni Sanaani',
    promptHint:
      'Reply in authentic Yemeni Sanaani dialect (اللهجة الصنعانية الأصيلة مثل: كيف انت، أشتي، مابش، ذلحين، ساع، قدهو، تمام خيرات، يا حيا).',
  },
  {
    id: 'yemeni_adeni',
    labelAr: 'اليمنية العدنية',
    labelEn: 'Yemeni Adeni',
    promptHint:
      'Reply in authentic Yemeni Adeni dialect (اللهجة العدنية اللطيفة مثل: إيش أخبارك، ذحين، شوف، باقولك، مافي شي، يا سيدي، حلو قوي).',
  },
  {
    id: 'yemeni_taizi',
    labelAr: 'اليمنية التعزية',
    labelEn: 'Yemeni Taizi',
    promptHint:
      'Reply in authentic Yemeni Taizi dialect (اللهجة التعزية مثل: إيش في، هكذا، أشتي، ماشي، ذلحين، تمام قوي، يابني).',
  },
  {
    id: 'saudi',
    labelAr: 'السعودية',
    labelEn: 'Saudi',
    promptHint:
      'Reply in natural Saudi Arabic (اللهجة السعودية مثل: هلا والله، وش أخبارك، أبشر، تمام، الحين، يعطيك العافية).',
  },
  {
    id: 'egyptian',
    labelAr: 'المصرية',
    labelEn: 'Egyptian',
    promptHint:
      'Reply in warm Egyptian Arabic (اللهجة المصرية مثل: أهلاً يا باشا، عامل إيه، دلوقتي، إزاي، تمام جداً، حاضر).',
  },
  {
    id: 'gulf',
    labelAr: 'الخليجية',
    labelEn: 'Gulf (Khaleeji)',
    promptHint:
      'Reply in natural Gulf Khaleeji Arabic (اللهجة الخليجية مثل: يا هلا، شلونك، الحين، زين، وايد حلو، ما قصرت).',
  },
  {
    id: 'levantine',
    labelAr: 'الشامية',
    labelEn: 'Levantine',
    promptHint:
      'Reply in friendly Levantine Arabic (اللهجة الشامية مثل: أهلاً وسهلاً، كيفك، هلق، شو أخبارك، منيح كتير، تكرم عينك).',
  },
  {
    id: 'iraqi',
    labelAr: 'العراقية',
    labelEn: 'Iraqi',
    promptHint:
      'Reply in warm Iraqi Arabic (اللهجة العراقية مثل: هلا بيك، شلونك، هسة، كلش زين، تدلل، عاشت ايدك).',
  },
  {
    id: 'moroccan',
    labelAr: 'المغربية',
    labelEn: 'Moroccan (Darija)',
    promptHint:
      'Reply in friendly Moroccan Darija (اللهجة المغربية الدارجة مثل: أهلاً، لاباس، دابا، مزيان بزاف، واخا، مرحبا بيك).',
  },
  {
    id: 'msa',
    labelAr: 'العربية الفصحى',
    labelEn: 'Modern Standard Arabic',
    promptHint: 'Reply in clear, modern, approachable Modern Standard Arabic.',
  },
];

export interface LanguageOption {
  id: LanguageId;
  labelAr: string;
  labelEn: string;
  bcp47: string;
}

export const LANGUAGES_CATALOG: LanguageOption[] = [
  { id: 'auto', labelAr: 'تلقائي', labelEn: 'Auto Detect', bcp47: 'ar-SA' },
  { id: 'ar', labelAr: 'العربية', labelEn: 'Arabic', bcp47: 'ar-SA' },
  { id: 'en', labelAr: 'English', labelEn: 'English', bcp47: 'en-US' },
  { id: 'fr', labelAr: 'Français', labelEn: 'French', bcp47: 'fr-FR' },
  { id: 'es', labelAr: 'Español', labelEn: 'Spanish', bcp47: 'es-ES' },
  { id: 'de', labelAr: 'Deutsch', labelEn: 'German', bcp47: 'de-DE' },
  { id: 'tr', labelAr: 'Türkçe', labelEn: 'Turkish', bcp47: 'tr-TR' },
  { id: 'ja', labelAr: '日本語', labelEn: 'Japanese', bcp47: 'ja-JP' },
  { id: 'zh', labelAr: '中文', labelEn: 'Chinese', bcp47: 'zh-CN' },
  { id: 'ko', labelAr: '한국어', labelEn: 'Korean', bcp47: 'ko-KR' },
  { id: 'hi', labelAr: 'हिन्दी', labelEn: 'Hindi', bcp47: 'hi-IN' },
  { id: 'ur', labelAr: 'اردو', labelEn: 'Urdu', bcp47: 'ur-PK' },
];

export const ANIMATION_CATALOG: { id: AnimationState; labelAr: string; labelEn: string }[] = [
  { id: 'idle', labelAr: 'انتظار', labelEn: 'Idle' },
  { id: 'walking', labelAr: 'مشي', labelEn: 'Walking' },
  { id: 'running', labelAr: 'ركض', labelEn: 'Running' },
  { id: 'sitting', labelAr: 'جلوس', labelEn: 'Sitting' },
  { id: 'standing', labelAr: 'وقوف', labelEn: 'Standing' },
  { id: 'dancing', labelAr: 'رقص', labelEn: 'Dancing' },
  { id: 'waving', labelAr: 'تلويح', labelEn: 'Waving' },
  { id: 'laughing', labelAr: 'ضحك', labelEn: 'Laughing' },
  { id: 'thinking', labelAr: 'تفكير', labelEn: 'Thinking' },
  { id: 'listening', labelAr: 'استماع', labelEn: 'Listening' },
  { id: 'talking', labelAr: 'تحدث', labelEn: 'Talking' },
  { id: 'sleeping', labelAr: 'نوم', labelEn: 'Sleeping' },
  { id: 'happy', labelAr: 'سعادة', labelEn: 'Happy' },
  { id: 'sad', labelAr: 'حزن', labelEn: 'Sad' },
  { id: 'surprised', labelAr: 'دهشة', labelEn: 'Surprised' },
];

export const OUTFIT_CATALOG: { id: OutfitId; labelAr: string; labelEn: string }[] = [
  { id: 'classic', labelAr: 'كلاسيكي', labelEn: 'Classic' },
  { id: 'hoodie', labelAr: 'هودي لطيف', labelEn: 'Cozy Hoodie' },
  { id: 'astronaut', labelAr: 'رائد فضاء', labelEn: 'Astronaut' },
  { id: 'explorer', labelAr: 'مستكشف', labelEn: 'Explorer' },
  { id: 'royal', labelAr: 'تاج ملكي', labelEn: 'Royal Crown' },
];

export const DEFAULT_USER_SETTINGS: UserSettings = {
  voiceId: 'child_boy',
  speechRate: 1.0,
  speechPitch: 1.0,
  language: 'auto',
  dialect: 'auto',
  autoDetectLang: true,
  continuousMode: false,
  ecoMode: false,
  outfit: 'classic',
  primaryColor: '#eef4ff',
  accentColor: '#06b6d4',
  eyeColor: '#22d3ee',
};

export function getVoicePreset(voiceId: VoiceId): VoicePreset {
  return VOICE_PRESETS.find((v) => v.id === voiceId) ?? VOICE_PRESETS[0];
}
