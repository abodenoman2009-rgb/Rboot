import type { AnimationState, ArabicDialectId, EmotionState } from './types';

export interface MovementCommandResult {
  isCommand: boolean;
  animation?: AnimationState;
  emotion?: EmotionState;
  replyAr?: string;
  replyEn?: string;
  moveTarget?: { x: number; z: number };
}

const QUESTION_PATTERN =
  /^(?:ما\s|ماهو|ماهي|ماذا|لماذا|ليش|كيف|متى|أين|وين|هل\s|اشرح|عرف|اخبرني|أخبرني|what\s|why\s|how\s|when\s|where\s|explain\s|tell me about\s)|[؟?]$/i;

const COMMAND_RULES: Array<{
  animation: AnimationState;
  emotion: EmotionState;
  patterns: RegExp[];
  replyAr: string;
  replyEn: string;
  moveTarget?: { x: number; z: number };
}> = [
  {
    animation: 'walking',
    emotion: 'happy',
    patterns: [
      /^(?:امش|امشِ|امشي|تمشى|تمش|تحرك|تقدم|سر للأمام|سير|walk|walk around|move forward)[\s!.]*$/i,
      /(?:من فضلك|لو سمحت|يا روبوت|روبوت)?\s*(?:امش|امشِ|امشي|تحرك للأمام|walk)\s*$/i,
    ],
    replyAr: 'حاضر! أنا أمشي الآن خطوة بخطوة.',
    replyEn: 'Sure! I am walking right now.',
    moveTarget: { x: 0.75, z: 0.65 },
  },
  {
    animation: 'running',
    emotion: 'happy',
    patterns: [
      /^(?:اركض|اجر|اجرِ|اجري|اركض بسرعة|اسرع|run|sprint|run fast)[\s!.]*$/i,
      /(?:من فضلك|يا روبوت)?\s*(?:اركض|اجرِ|اجري|run)\s*$/i,
    ],
    replyAr: 'هيا بنا! أنا أركض بسرعة الآن!',
    replyEn: 'Wheee! I am running fast now!',
    moveTarget: { x: -0.9, z: 0.8 },
  },
  {
    animation: 'sitting',
    emotion: 'neutral',
    patterns: [
      /^(?:اجلس|اقعد|اجلس هنا|قعد|sit|sit down)[\s!.]*$/i,
      /(?:من فضلك|يا روبوت)?\s*(?:اجلس|اقعد|sit down)\s*$/i,
    ],
    replyAr: 'حاضر، سأجلس وأرتاح قليلاً.',
    replyEn: 'Okay, sitting down nicely now.',
    moveTarget: { x: 0, z: 0 },
  },
  {
    animation: 'standing',
    emotion: 'neutral',
    patterns: [
      /^(?:قف|اوقف|انهض|قوم|قم|وقف|stand|stand up|get up)[\s!.]*$/i,
      /(?:من فضلك|يا روبوت)?\s*(?:قف|انهض|قم|stand up)\s*$/i,
    ],
    replyAr: 'أنا واقف ومستعد لخدمتك!',
    replyEn: 'Standing up and ready to help!',
    moveTarget: { x: 0, z: 0 },
  },
  {
    animation: 'walking',
    emotion: 'happy',
    patterns: [
      /^(?:تعال|تعال هنا|اقترب|قرب|جي عندي|come|come here|approach)[\s!.]*$/i,
      /(?:من فضلك|يا روبوت)?\s*(?:تعال هنا|اقترب|تعال|come here)\s*$/i,
    ],
    replyAr: 'أنا قادم إليك الآن!',
    replyEn: 'Coming right over to you!',
    moveTarget: { x: 0, z: 1.15 },
  },
  {
    animation: 'dancing',
    emotion: 'laughing',
    patterns: [
      /^(?:ارقص|رقص|ارقص لي|هز|dance|do a dance|boogie)[\s!.]*$/i,
      /(?:من فضلك|يا روبوت)?\s*(?:ارقص|dance)\s*$/i,
    ],
    replyAr: 'يلا نحتفل! شاهد رقصتي اللطيفة!',
    replyEn: 'Let’s dance! Watch my happy moves!',
  },
  {
    animation: 'waving',
    emotion: 'happy',
    patterns: [
      /^(?:لوح|لوّح|لوح بيدك|سلم|أشر بيدك|wave|wave your hand|say hi)[\s!.]*$/i,
      /(?:من فضلك|يا روبوت)?\s*(?:لوح بيدك|لوح|سلم|wave)\s*$/i,
    ],
    replyAr: 'أهلاً بك! ألوّح لك بيدي بكل سعادة!',
    replyEn: 'Hello there! Waving happily to you!',
  },
  {
    animation: 'laughing',
    emotion: 'laughing',
    patterns: [
      /^(?:اضحك|قهقه|اضحك بصوت|laugh|haha|giggle)[\s!.]*$/i,
      /(?:من فضلك|يا روبوت)?\s*(?:اضحك|laugh)\s*$/i,
    ],
    replyAr: 'هاهاها! الضحك معك يجعل يومي أجمل!',
    replyEn: 'Hahaha! Laughing with you makes me so happy!',
  },
  {
    animation: 'thinking',
    emotion: 'thinking',
    patterns: [
      /^(?:فكر|فكّر|تأمل|think|ponder)[\s!.]*$/i,
    ],
    replyAr: 'هممم... دعني أفكر بعمق!',
    replyEn: 'Hmm... let me think carefully!',
  },
  {
    animation: 'sleeping',
    emotion: 'sleeping',
    patterns: [
      /^(?:نم|نام|ارقد|اخلد للنوم|sleep|go to sleep|nap|goodnight)[\s!.]*$/i,
      /(?:من فضلك|يا روبوت)?\s*(?:نم|نام|go to sleep)\s*$/i,
    ],
    replyAr: 'تصبح على خير... سأغفو قليلاً الآن.',
    replyEn: 'Goodnight... taking a little robot nap now.',
    moveTarget: { x: 0, z: 0 },
  },
  {
    animation: 'standing',
    emotion: 'happy',
    patterns: [
      /^(?:استيقظ|اصح|اصحَ|اصحى|افق|قم من النوم|wake up|wake)[\s!.]*$/i,
      /(?:من فضلك|يا روبوت)?\s*(?:استيقظ|اصحى|wake up)\s*$/i,
    ],
    replyAr: 'صباح النشاط! لقد استيقظت وأنا بكامل طاقتي!',
    replyEn: 'I am wide awake and full of energy!',
    moveTarget: { x: 0, z: 0 },
  },
  {
    animation: 'happy',
    emotion: 'happy',
    patterns: [
      /^(?:افرح|ابتسم|كن سعيدا|كن سعيداً|be happy|smile|cheer)[\s!.]*$/i,
    ],
    replyAr: 'يا فرحتي! أنا سعيد جداً بوجودك!',
    replyEn: 'Yay! I am super happy to be with you!',
  },
  {
    animation: 'sad',
    emotion: 'sad',
    patterns: [
      /^(?:احزن|كن حزينا|كن حزيناً|be sad|act sad)[\s!.]*$/i,
    ],
    replyAr: 'أوه... أشعر ببعض الحزن الآن، لكنني أثق أنك ستسعدني.',
    replyEn: 'Aww... feeling a little blue right now.',
  },
  {
    animation: 'surprised',
    emotion: 'surprised',
    patterns: [
      /^(?:تفاجأ|اندهش|تعجب|be surprised|act surprised|wow)[\s!.]*$/i,
    ],
    replyAr: 'واو! يا للمفاجأة المذهلة!',
    replyEn: 'Whoa! What a big surprise!',
  },
];

export function parseMovementCommand(input: string): MovementCommandResult {
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 60) {
    return { isCommand: false };
  }

  // Never misclassify questions as movement commands
  if (QUESTION_PATTERN.test(trimmed)) {
    return { isCommand: false };
  }

  for (const rule of COMMAND_RULES) {
    if (rule.patterns.some((p) => p.test(trimmed))) {
      return {
        isCommand: true,
        animation: rule.animation,
        emotion: rule.emotion,
        replyAr: rule.replyAr,
        replyEn: rule.replyEn,
        moveTarget: rule.moveTarget,
      };
    }
  }

  return { isCommand: false };
}

const DIALECT_COMMAND_PATTERNS: Array<{ dialect: ArabicDialectId; regex: RegExp }> = [
  { dialect: 'yemeni_sanaani', regex: /(?:صنعاني|الصنعانية|sanaani)/i },
  { dialect: 'yemeni_adeni', regex: /(?:عدني|العدنية|adeni)/i },
  { dialect: 'yemeni_taizi', regex: /(?:تعزي|التعزية|taizi)/i },
  { dialect: 'yemeni_general', regex: /(?:يمني|اليمنية|yemeni)/i },
  { dialect: 'saudi', regex: /(?:سعودي|السعودية|saudi)/i },
  { dialect: 'egyptian', regex: /(?:مصري|المصرية|egyptian)/i },
  { dialect: 'gulf', regex: /(?:خليجي|الخليجية|gulf|khaleeji)/i },
  { dialect: 'levantine', regex: /(?:شامي|الشامية|سوري|لبناني|levantine)/i },
  { dialect: 'iraqi', regex: /(?:عراقي|العراقية|iraqi)/i },
  { dialect: 'moroccan', regex: /(?:مغربي|المغربية|الدارجة|moroccan|darija)/i },
  { dialect: 'msa', regex: /(?:فصحى|الفصحى|standard arabic)/i },
];

export function parseDialectSwitchCommand(input: string): ArabicDialectId | null {
  const trimmed = input.trim();
  const wantsSwitch =
    /(?:تكلم|تحدث|تكلّم|غيّر اللهجة|غير اللهجة|حوّل اللهجة|حول اللهجة|استخدم اللهجة|بلهجة|باللهجة|speak in|switch to.*dialect)/i.test(
      trimmed
    );
  if (!wantsSwitch || trimmed.length > 90) {
    return null;
  }

  for (const item of DIALECT_COMMAND_PATTERNS) {
    if (item.regex.test(trimmed)) {
      return item.dialect;
    }
  }
  return null;
}

export function shouldTriggerWebSearch(input: string): boolean {
  const trimmed = input.trim();
  return /(?:ابحث|بحث|أخبار|اخبار|سعر|أسعار|اسعار|اليوم|الآن|حاليا|حالياً|أحدث|احدث|جديد|طقس|درجة الحرارة|مباراة|عملة|دولار|ذهب|بيتكوين|منتج|مقارنة|search|latest|news|price|today|weather|current|2025|2026)/i.test(
    trimmed
  );
}
