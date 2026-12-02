import fs from 'fs';
import path from 'path';

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function slugify(s) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

const DIST_FIX = {
  Ntr: 'NTR',
  'Y.S.R. Kadapa': 'YSR Kadapa',
};

const AC_DIST_OVERRIDE = {
  Yerragondapalem: 'Markapuram',
  Markapuram: 'Markapuram',
  Giddalur: 'Markapuram',
  Kanigiri: 'Markapuram',
  Rampachodavaram: 'Polavaram',
};

async function main() {
  const [acRes, vilRes] = await Promise.all([
    fetch(
      'https://raw.githubusercontent.com/satishvmadala/andhrapradesh_opendata_locations/main/Final_Andhra_Constituencies_2024.json'
    ),
    fetch(
      'https://raw.githubusercontent.com/mchittineni/india-village-finder/main/andhra_pradesh/data/andhra_pradesh_villages.csv'
    ),
  ]);

  if (!acRes.ok) throw new Error(`AC fetch failed: ${acRes.status}`);
  if (!vilRes.ok) throw new Error(`Villages fetch failed: ${vilRes.status}`);

  const acData = await acRes.json();
  const vilCsv = await vilRes.text();
  const lines = vilCsv.trim().split(/\r?\n/).slice(1);

  const districtsMap = new Map();
  const mandalsMap = new Map();
  const villagesByDistrict = new Map();

  for (const line of lines) {
    if (!line.trim()) continue;
    const cols = parseCsvLine(line);
    const rawDist = cols[1];
    const distCode = cols[2];
    const mandalName = cols[3];
    const mandalCode = cols[4];
    const villageName = cols[5];
    const villageNative = cols[6];
    const villageCode = cols[8];
    const pincode = cols[9];
    if (!rawDist || !mandalName || !villageName) continue;

    const distName = DIST_FIX[rawDist] || rawDist;
    const distId = slugify(distName);

    if (!districtsMap.has(distId)) {
      districtsMap.set(distId, { id: distId, name: distName, code: distCode });
    }

    const mandalKey = `${distId}|${slugify(mandalName)}`;
    if (!mandalsMap.has(mandalKey)) {
      mandalsMap.set(mandalKey, {
        id: slugify(mandalName),
        name: mandalName,
        code: mandalCode,
        district_id: distId,
      });
    }

    if (!villagesByDistrict.has(distId)) villagesByDistrict.set(distId, []);
    villagesByDistrict.get(distId).push({
      m: mandalName,
      n: villageName,
      t: villageNative || '',
      c: villageCode || '',
      p: pincode || '',
    });
  }

  const constituencies = acData
    .map((ac) => {
      const overrideDist = AC_DIST_OVERRIDE[ac.ac_name];
      const distName = overrideDist || DIST_FIX[ac.district_name] || ac.district_name;
      return {
        ac_no: ac.ac_no,
        id: ac.constituency_id,
        name: ac.ac_name,
        reservation:
          !ac.reservation || ac.reservation.toLowerCase() === 'none' ? 'Gen' : ac.reservation,
        loksabha: ac.loksabha_constituency_name,
        district_id: slugify(distName),
        district_name: distName,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const districts = Array.from(districtsMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  const mandals = Array.from(mandalsMap.values()).sort((a, b) => a.name.localeCompare(b.name));

  const outDir = path.join(process.cwd(), 'src', 'data', 'ap');
  const vilDir = path.join(outDir, 'villages');
  fs.mkdirSync(vilDir, { recursive: true });

  fs.writeFileSync(
    path.join(outDir, 'hierarchy.json'),
    JSON.stringify(
      {
        state: 'Andhra Pradesh',
        districts,
        constituencies,
        mandals,
      },
      null,
      2
    )
  );

  let totalVillages = 0;
  for (const [distId, vList] of villagesByDistrict.entries()) {
    vList.sort((a, b) => a.n.localeCompare(b.n));
    totalVillages += vList.length;
    fs.writeFileSync(path.join(vilDir, `${distId}.json`), JSON.stringify(vList));
  }

  console.log('Generated:', {
    districts: districts.length,
    constituencies: constituencies.length,
    mandals: mandals.length,
    totalVillages,
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
