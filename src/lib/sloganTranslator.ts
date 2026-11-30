import { IndianLanguage } from './mgmtI18n';

const DEFAULT_SLOGAN_TRANSLATIONS: Record<IndianLanguage, string> = {
  en: 'For the People... In Service of the People...',
  te: 'ప్రజల కోసం... ప్రజా సేవలో...',
  hi: 'जनता के लिए... जनता की सेवा में...',
  ta: 'மக்களுக்காக... மக்கள் சேவையில்...',
  kn: 'ಜನರಿಗಾಗಿ... ಜನರ ಸೇವೆಯಲ್ಲಿ...',
  ml: 'ജനങ്ങൾക്കായി... ജനസേവനത്തിൽ...',
  bn: 'জনগণের জন্য... জনগণের সেবায়...',
  mr: 'लोकांसाठी... लोकसेवेत...',
  gu: 'લોકો માટે... લોકસેવામાં...',
};

const ALL_LANGS: IndianLanguage[] = ['en', 'te', 'hi', 'ta', 'kn', 'ml', 'bn', 'mr', 'gu'];

/**
 * Extracts a human-readable single string from either a plain slogan or a cached 9-language JSON slogan.
 */
export function extractPrimarySlogan(rawSlogan?: string | null): string {
  if (!rawSlogan) return DEFAULT_SLOGAN_TRANSLATIONS.te;
  const trimmed = rawSlogan.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, string>;
      return parsed._default || parsed.te || parsed.en || Object.values(parsed)[0] || trimmed;
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}

/**
 * Resolves the localized slogan for a given UI language without any runtime API calls.
 */
export function resolveLocalizedSlogan(rawSlogan: string | null | undefined, lang: IndianLanguage): string {
  if (!rawSlogan) return DEFAULT_SLOGAN_TRANSLATIONS[lang] || DEFAULT_SLOGAN_TRANSLATIONS.en;
  const trimmed = rawSlogan.trim();

  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, string>;
      return (
        parsed[lang] ||
        parsed.en ||
        parsed._default ||
        DEFAULT_SLOGAN_TRANSLATIONS[lang] ||
        trimmed
      );
    } catch {
      return trimmed;
    }
  }

  // Built-in 9-language dictionary for the default slogan
  const normalized = trimmed.toLowerCase();
  if (
    trimmed === DEFAULT_SLOGAN_TRANSLATIONS.te ||
    normalized.includes('for the people') ||
    normalized.includes('in service of the people')
  ) {
    return DEFAULT_SLOGAN_TRANSLATIONS[lang] || trimmed;
  }

  return trimmed;
}

/**
 * Calls Google Gemini API ONCE on save to translate a custom slogan into all 9 Indian languages
 * and returns a JSON string to cache in Supabase `organizations.constituency_slogan`.
 */
export async function translateSloganToAllLanguages(rawInput: string): Promise<string> {
  const cleanText = extractPrimarySlogan(rawInput);
  if (!cleanText) return JSON.stringify({ _default: DEFAULT_SLOGAN_TRANSLATIONS.te, ...DEFAULT_SLOGAN_TRANSLATIONS });

  // If it matches the built-in default slogan, return the instant local 9-language map (0 API calls)
  if (
    cleanText === DEFAULT_SLOGAN_TRANSLATIONS.te ||
    cleanText.toLowerCase().includes('for the people')
  ) {
    return JSON.stringify({ _default: cleanText, ...DEFAULT_SLOGAN_TRANSLATIONS });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return cleanText;
  }

  const prompt = `Translate this civic/political constituency slogan accurately and naturally into all 9 languages listed below. Return ONLY valid JSON with these exact keys (no markdown fences, no extra text):
{"en":"","te":"","hi":"","ta":"","kn":"","ml":"","bn":"","mr":"","gu":""}

Slogan: "${cleanText.replace(/"/g, '\\"')}"`;

  const models = ['gemini-3.8-flash', 'gemini-3.8-flash-lite', 'gemini-2.5-flash'];

  for (const model of models) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.2,
              responseMimeType: 'application/json',
            },
          }),
        }
      );

      if (!res.ok) continue;
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) continue;

      const cleanedJson = text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      const parsed = JSON.parse(cleanedJson) as Record<string, string>;

      const map: Record<string, string> = { _default: cleanText };
      for (const code of ALL_LANGS) {
        if (parsed[code] && typeof parsed[code] === 'string') {
          map[code] = parsed[code].trim();
        }
      }

      if (Object.keys(map).length > 2) {
        return JSON.stringify(map);
      }
    } catch (err) {
      console.warn(`[Gemini Slogan Translate (${model})]:`, err);
    }
  }

  return cleanText;
}
