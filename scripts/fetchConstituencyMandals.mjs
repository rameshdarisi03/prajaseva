import fs from 'fs';
import path from 'path';

const hierarchyPath = path.join(process.cwd(), 'src', 'data', 'ap', 'hierarchy.json');
const hierarchy = JSON.parse(fs.readFileSync(hierarchyPath, 'utf-8'));

function cleanWikiLink(raw) {
  return raw
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '')
    .replace(/<ref[^/]*\/>/gi, '')
    .replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/\{\{[^}]+\}\}/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/''+/g, '')
    .trim();
}

function normName(s) {
  return s
    .toLowerCase()
    .replace(/\bmandal\b/g, '')
    .replace(/\b(rural|urban|part|municipality|municipal corporation|city|town)\b/g, '')
    .replace(/[^a-z0-9]/g, '');
}

async function fetchWikiBatch(titles) {
  const url = `https://en.wikipedia.org/w/api.php?action=query&prop=revisions&rvprop=content&rvslots=main&format=json&redirects=1&titles=${encodeURIComponent(
    titles.join('|')
  )}`;
  const res = await fetch(url, { headers: { 'User-Agent': 'PrajaSeva-Setup/1.0' } });
  const data = await res.json();
  const pages = data.query?.pages || {};
  const redirects = {};
  for (const r of data.query?.redirects || []) redirects[r.from] = r.to;
  const normalized = {};
  for (const n of data.query?.normalized || []) normalized[n.from] = n.to;

  const byTitle = {};
  for (const p of Object.values(pages)) {
    byTitle[p.title] = p.revisions?.[0]?.slots?.main?.['*'] || '';
  }
  return { byTitle, redirects, normalized };
}

function extractMandalsFromWikitext(wikitext) {
  const mandalSecMatch = wikitext.match(/==[^=\n]*Mandals?[^=\n]*==([\s\S]*?)(?:\n==[^=]|$)/i);
  if (mandalSecMatch) {
    const sec = mandalSecMatch[1];
    const tableMatch = sec.match(/\{\|[\s\S]*?\|\}/);
    if (tableMatch) {
      const rows = tableMatch[0].split(/\n\|-/).slice(1);
      const found = [];
      for (const row of rows) {
        const lines = row
          .split('\n')
          .map((l) => l.trim())
          .filter((l) => l.startsWith('|') && !l.startsWith('|-') && !l.startsWith('|}'));
        if (lines.length === 0) continue;
        for (const l of lines) {
          const cell = cleanWikiLink(l.replace(/^\|+\s*/, '').split('||')[0]);
          if (!cell || /^\d+$/.test(cell) || cell.startsWith('!')) continue;
          found.push(cell);
          break;
        }
      }
      if (found.length > 0) return found;
    }

    const listItems = sec
      .split('\n')
      .filter((l) => /^\s*[*#]/.test(l))
      .map((l) => cleanWikiLink(l.replace(/^\s*[*#]+\s*/, '')));
    if (listItems.length > 0) return listItems.filter(Boolean);
  }
  return [];
}

async function main() {
  const listRes = await fetch(
    'https://en.wikipedia.org/w/api.php?action=parse&page=List_of_constituencies_of_the_Andhra_Pradesh_Legislative_Assembly&prop=wikitext&format=json',
    { headers: { 'User-Agent': 'PrajaSeva-Setup/1.0' } }
  );
  const listJson = await listRes.json();
  const listText = listJson.parse.wikitext['*'];
  const idx = Math.max(0, listText.indexOf('Ichchapuram') - 200);
  const tableText = listText.slice(idx);

  const linkRegex = /\[\[([^|\]]+Assembly constituency)\|([^\]]+)\]\]/g;
  const acPages = new Map();
  let m;
  while ((m = linkRegex.exec(tableText)) !== null) {
    const pageTitle = m[1].trim();
    const label = m[2].trim();
    if (!acPages.has(label)) {
      acPages.set(label, pageTitle);
    }
    if (acPages.size >= 175) break;
  }

  const titles = Array.from(acPages.values());
  const allContent = {};
  const allRedirects = {};
  const allNormalized = {};

  for (let i = 0; i < titles.length; i += 45) {
    const batch = titles.slice(i, i + 45);
    const { byTitle, redirects, normalized } = await fetchWikiBatch(batch);
    Object.assign(allContent, byTitle);
    Object.assign(allRedirects, redirects);
    Object.assign(allNormalized, normalized);
  }

  const EXPLICIT_MANDALS = {
    Kovuru: ['Buchireddipalem', 'Indukurpet', 'Kodavalur', 'Kovur', 'Vidavalur'],
    Machilipatnam: ['Machilipatnam North', 'Machilipatnam South'],
    'Rajahmundry City': ['Rajamahendravaram Urban'],
    'Visakhapatnam West': ['Gopalapatnam', 'Mulagada'],
  };

  const missing = [];

  for (const ac of hierarchy.constituencies) {
    if (EXPLICIT_MANDALS[ac.name]) {
      ac.mandals = [...EXPLICIT_MANDALS[ac.name]].sort((a, b) => a.localeCompare(b));
      continue;
    }
    let wikiTitle = acPages.get(ac.name) || `${ac.name} Assembly constituency`;
    if (allNormalized[wikiTitle]) wikiTitle = allNormalized[wikiTitle];
    if (allRedirects[wikiTitle]) wikiTitle = allRedirects[wikiTitle];

    const content = allContent[wikiTitle] || '';
    const rawMandals = extractMandalsFromWikitext(content);

    const distMandals = hierarchy.mandals.filter((md) => md.district_id === ac.district_id);
    const matchedMandals = [];

    for (const rm of rawMandals) {
      const cleaned = rm.replace(/\s*\(Part\)\s*/gi, '').trim();
      const targetNorm = normName(cleaned);
      if (!targetNorm) continue;

      const match =
        distMandals.find((md) => normName(md.name) === targetNorm) ||
        hierarchy.mandals.find((md) => normName(md.name) === targetNorm) ||
        distMandals.find(
          (md) => normName(md.name).includes(targetNorm) || targetNorm.includes(normName(md.name))
        );

      if (match) {
        if (!matchedMandals.includes(match.name)) matchedMandals.push(match.name);
      } else if (!matchedMandals.includes(cleaned)) {
        matchedMandals.push(cleaned);
      }
    }

    // Fallback for urban/single-mandal constituencies where Wikipedia has no Mandals table
    if (matchedMandals.length === 0) {
      const acNorm = normName(ac.name);
      const urbanMatches = distMandals.filter((md) => normName(md.name) === acNorm);
      for (const um of urbanMatches) {
        if (!matchedMandals.includes(um.name)) matchedMandals.push(um.name);
      }
    }

    if (matchedMandals.length === 0) {
      missing.push({ ac: ac.name, district: ac.district_name });
    }
    ac.mandals = matchedMandals.sort((a, b) => a.localeCompare(b));
  }

  fs.writeFileSync(hierarchyPath, JSON.stringify(hierarchy, null, 2));
  console.log('Updated hierarchy.json! Missing:', missing.length, missing);
}

main().catch(console.error);
