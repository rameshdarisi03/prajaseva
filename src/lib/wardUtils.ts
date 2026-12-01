const WARD_WORD_BY_LANG: Record<string, string> = {
  en: 'Ward',
  te: 'వార్డు',
  hi: 'वार्ड',
  ta: 'வார்டு',
  kn: 'ವಾರ್ಡ್',
  ml: 'വാർഡ്',
  bn: 'ওয়ার্ড',
  mr: 'वॉर्ड',
  gu: 'વોર્ડ',
};

/**
 * Returns the localized word for "Ward" in the selected UI language.
 */
export function getLocalizedWardWord(lang?: string | null): string {
  if (!lang) return 'Ward';
  return WARD_WORD_BY_LANG[lang] || 'Ward';
}

/**
 * Formats a ward number badge respecting the selected language (e.g., "Ward 01" or "వార్డు 01").
 */
export function formatWardBadge(wardNumber?: string | null, lang?: string | null): string {
  const num = (wardNumber || '').trim();
  const word = getLocalizedWardWord(lang);
  return num ? `${word} ${num}` : word;
}

/**
 * Strips any redundant leading "Ward <number> [-:]?" prefix from a ward/area name.
 * Example: ("02", "Ward 02 - Payakaraopeta region") -> "Payakaraopeta region"
 * Example: ("03", "Ward 03") -> ""
 */
export function stripWardNumberPrefix(wardNumber?: string | null, name?: string | null): string {
  const rawName = (name || '').trim();
  if (!rawName) return '';
  const num = (wardNumber || '').trim();
  const escapedNum = num.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = escapedNum
    ? new RegExp(`^(?:ward\\s*#?\\s*0*${escapedNum}\\b|0*${escapedNum}\\b)\\s*[-–—:]*\\s*`, 'i')
    : /^ward\s*#?\s*\d+\s*[-–—:]*\s*/i;
  return rawName.replace(pattern, '').trim();
}

/**
 * Formats a ward for dropdowns & single-line pills without ever duplicating the ward number,
 * respecting the selected UI language.
 * Example: ("02", "Ward 02 - Payakaraopeta", "en") -> "Ward 02 - Payakaraopeta"
 * Example: ("02", "Ward 02 - Payakaraopeta", "te") -> "వార్డు 02 - Payakaraopeta"
 */
export function formatWardDisplay(
  wardNumber?: string | null,
  name?: string | null,
  lang?: string | null
): string {
  const num = (wardNumber || '').trim();
  const area = stripWardNumberPrefix(num, name);
  const badge = formatWardBadge(num, lang);
  if (num && area) return `${badge} - ${area}`;
  if (num) return badge;
  return area || getLocalizedWardWord(lang);
}
