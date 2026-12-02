import { NextRequest, NextResponse } from 'next/server';
import hierarchy from '@/data/ap/hierarchy.json';

export const dynamic = 'force-dynamic';

const VALID_DISTRICT_IDS = new Set(hierarchy.districts.map((d) => d.id));

/**
 * GET /api/locations
 * Cascading official Andhra Pradesh (2026: 28 districts, 175 constituencies, 688 mandals, 17,954 villages/panchayats)
 * - No params or ?level=districts -> { states, districts }
 * - ?districtId=<id> -> { constituencies, mandals }
 * - ?districtId=<id>&mandal=<name> -> { villages }
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const districtId = (searchParams.get('districtId') || '').trim().toLowerCase();
  const mandal = (searchParams.get('mandal') || '').trim();

  if (!districtId) {
    return NextResponse.json({
      success: true,
      states: [{ id: 'AP', name: hierarchy.state }],
      districts: hierarchy.districts,
    });
  }

  if (!VALID_DISTRICT_IDS.has(districtId)) {
    return NextResponse.json({ error: 'Invalid districtId' }, { status: 400 });
  }

  if (!mandal) {
    const constituencyName = (searchParams.get('constituency') || '').trim().toLowerCase();
    const constituencies = hierarchy.constituencies.filter((c) => c.district_id === districtId);
    const matchedAc = constituencyName
      ? constituencies.find((c) => c.name.toLowerCase() === constituencyName)
      : null;
    const allDistMandals = hierarchy.mandals.filter((m) => m.district_id === districtId);
    const mandals =
      matchedAc && Array.isArray((matchedAc as any).mandals) && (matchedAc as any).mandals.length > 0
        ? (matchedAc as any).mandals.map((mName: string) => {
            const existing = allDistMandals.find((m) => m.name.toLowerCase() === mName.toLowerCase());
            return (
              existing || {
                id: mName.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
                name: mName,
                code: '',
                district_id: districtId,
              }
            );
          })
        : allDistMandals;

    return NextResponse.json({
      success: true,
      constituencies,
      mandals,
    });
  }

  try {
    const mod = await import(`@/data/ap/villages/${districtId}.json`);
    const allVillages: Array<{ m: string; n: string; t: string; c: string; p: string }> =
      mod.default || mod;
    const mandalLower = mandal.toLowerCase();
    const villages = allVillages
      .filter((v) => v.m.toLowerCase() === mandalLower)
      .map((v) => ({
        name: v.n,
        nativeName: v.t,
        code: v.c,
        pincode: v.p,
      }));

    return NextResponse.json({
      success: true,
      villages,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'Failed to load villages for district' },
      { status: 500 }
    );
  }
}
