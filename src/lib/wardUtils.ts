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
 * Formats a ward for dropdowns & single-line pills without ever duplicating the ward number.
 * Example: ("02", "Ward 02 - Payakaraopeta") -> "Ward 02 - Payakaraopeta"
 * Example: ("03", "Ward 03") -> "Ward 03"
 * Example: ("01", "Tandava region") -> "Ward 01 - Tandava region"
 */
export function formatWardDisplay(wardNumber?: string | null, name?: string | null): string {
  const num = (wardNumber || '').trim();
  const area = stripWardNumberPrefix(num, name);
  if (num && area) return `Ward ${num} - ${area}`;
  if (num) return `Ward ${num}`;
  return area || 'Ward';
}
