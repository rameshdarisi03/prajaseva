import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { verifySignedOtpToken } from '@/lib/otpStore';
import { sendStaffOnboardingMessage } from '@/lib/whatsapp';
import { extractPrimarySlogan, translateSloganToAllLanguages } from '@/lib/sloganTranslator';

function verifyFounderRequest(req: NextRequest): boolean {
  const masterPhone = (process.env.FOUNDER_PHONE || '9206651295').replace(/\D/g, '').slice(-10);
  const sessionCookie = req.cookies.get('ps_founder_session')?.value;
  return verifySignedOtpToken(sessionCookie, `founder_${masterPhone}`, 'AUTHENTICATED').valid;
}

// GET: List all enrolled constituencies + live counts (staff, wards, complaints)
export async function GET(req: NextRequest) {
  if (!verifyFounderRequest(req)) {
    return NextResponse.json({ error: 'Unauthorized: Founder session required' }, { status: 401 });
  }

  try {
    const [orgsRes, staffRes, wardsRes, complaintsRes] = await Promise.all([
      supabaseAdmin.from('organizations').select('*').order('created_at', { ascending: false }),
      supabaseAdmin.from('staff_whitelist').select('id, organization_id, is_active').eq('is_active', true),
      supabaseAdmin.from('wards').select('id, organization_id'),
      supabaseAdmin.from('complaints').select('id, organization_id, status'),
    ]);

    if (orgsRes.error) {
      return NextResponse.json({ error: orgsRes.error.message }, { status: 500 });
    }

    const staffList = staffRes.data || [];
    const wardsList = wardsRes.data || [];
    const complaintsList = complaintsRes.data || [];

    const enriched = (orgsRes.data || []).map((org) => {
      const orgComplaints = complaintsList.filter((c) => c.organization_id === org.id);
      const {
        custom_supabase_anon_key: _k1,
        custom_whatsapp_access_token: _k2,
        ...safeOrg
      } = org;
      return {
        ...safeOrg,
        stats: {
          staffCount: staffList.filter((s) => s.organization_id === org.id).length,
          wardCount: wardsList.filter((w) => w.organization_id === org.id).length,
          complaintCount: orgComplaints.length,
          resolvedCount: orgComplaints.filter((c) => c.status === 'RESOLVED').length,
        },
      };
    });

    return NextResponse.json({ success: true, organizations: enriched });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 });
  }
}

// POST: Enroll a new constituency/organization + Primary Admin + Initial Wards + BYOK Slots
export async function POST(req: NextRequest) {
  if (!verifyFounderRequest(req)) {
    return NextResponse.json({ error: 'Unauthorized: Founder session required' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const {
      name,
      slug,
      founderPhone,
      adminName,
      mlaName,
      mlaDesignation,
      partyName,
      partyPrimaryColor,
      partySecondaryColor,
      constituencySlogan,
      customDomain,
      whatsappGroupMla,
      whatsappGroupTown,
      infrastructureMode,
      customSupabaseUrl,
      customSupabaseAnonKey,
      customWhatsappPhoneNumberId,
      customWhatsappAccessToken,
      customZohoFolderId,
      initialWardCount = 5,
      starterWards,
    } = body;

    if (!name?.trim() || !founderPhone?.trim() || !mlaName?.trim()) {
      return NextResponse.json(
        { error: 'Constituency Name, Leader Name, and Admin Mobile are required.' },
        { status: 400 }
      );
    }

    const cleanPhone = String(founderPhone).replace(/\D/g, '').slice(-10);
    if (cleanPhone.length !== 10) {
      return NextResponse.json({ error: 'Valid 10-digit Indian mobile number required.' }, { status: 400 });
    }

    const generateServerOrgId12 = () => {
      const letters = 'abcdefghjkmnpqrstuvwxyz';
      const digits = '23456789';
      const all = letters + digits;
      let out = '';
      for (let i = 0; i < 12; i++) {
        out += all[Math.floor(Math.random() * all.length)];
      }
      return out;
    };

    const cleanSlug = slug?.trim()
      ? String(slug)
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9_-]/g, '')
      : generateServerOrgId12();

    const cachedSlogan = await translateSloganToAllLanguages(
      constituencySlogan?.trim() || 'ప్రజల కోసం... ప్రజా సేవలో...'
    );

    const { data: newOrg, error: orgErr } = await supabaseAdmin
      .from('organizations')
      .insert({
        name: name.trim(),
        slug: cleanSlug,
        custom_domain: customDomain?.trim() || null,
        founder_phone: cleanPhone,
        mla_name: mlaName.trim(),
        mla_designation: mlaDesignation?.trim() || 'Member of Legislative Assembly (MLA)',
        party_name: partyName?.trim() || null,
        party_primary_color: partyPrimaryColor || '#16A34A',
        party_secondary_color: partySecondaryColor || '#F59E0B',
        constituency_slogan: cachedSlogan,
        whatsapp_group_mla: whatsappGroupMla?.trim() || null,
        whatsapp_group_town: whatsappGroupTown?.trim() || null,
        infrastructure_mode: infrastructureMode === 'DEDICATED_BYOK' ? 'DEDICATED_BYOK' : 'SHARED',
        custom_supabase_url: customSupabaseUrl?.trim() || null,
        custom_supabase_anon_key: customSupabaseAnonKey?.trim() || null,
        custom_whatsapp_phone_number_id: customWhatsappPhoneNumberId?.trim() || null,
        custom_whatsapp_access_token: customWhatsappAccessToken?.trim() || null,
        custom_zoho_folder_id: customZohoFolderId?.trim() || null,
      })
      .select()
      .single();

    if (orgErr) {
      if (orgErr.code === '23505') {
        return NextResponse.json(
          { error: 'An organization with this slug or custom domain already exists.' },
          { status: 400 }
        );
      }
      return NextResponse.json({ error: orgErr.message }, { status: 500 });
    }

    // 1. Seed Primary Constituency Admin in staff_whitelist
    const primaryAdminName = adminName?.trim() || `${mlaName.trim()} (Admin)`;
    await supabaseAdmin.from('staff_whitelist').insert({
      organization_id: newOrg.id,
      full_name: primaryAdminName,
      phone: cleanPhone,
      role: 'ADMIN',
      pin_hash: '',
      assigned_ward_id: null,
      assigned_ward_ids: [],
      is_active: true,
    });

    // 2. Seed Initial Wards so Citizen Portal is immediately usable
    if (Array.isArray(starterWards) && starterWards.length > 0) {
      const cleanWards = starterWards
        .map((w: any) => String(w || '').trim())
        .filter(Boolean)
        .slice(0, 100);
      if (cleanWards.length > 0) {
        const wardRows = cleanWards.map((wName: string, idx: number) => {
          const num = String(idx + 1).padStart(2, '0');
          return {
            organization_id: newOrg.id,
            ward_number: num,
            name: wName,
          };
        });
        await supabaseAdmin.from('wards').insert(wardRows);
      }
    } else if (Number(initialWardCount) > 0) {
      const wardTotal = Math.min(Math.max(Number(initialWardCount), 1), 50);
      const wardRows = Array.from({ length: wardTotal }, (_, idx) => {
        const num = String(idx + 1).padStart(2, '0');
        return {
          organization_id: newOrg.id,
          ward_number: num,
          name: `Ward ${num}`,
        };
      });
      await supabaseAdmin.from('wards').insert(wardRows);
    }

    // 3. Dispatch WhatsApp Onboarding Message to Constituency Admin
    try {
      await sendStaffOnboardingMessage({
        phone: cleanPhone,
        fullName: primaryAdminName,
        role: 'ADMIN',
        orgName: newOrg.name,
      });
    } catch (e) {
      console.warn('[Founder Org Enroll WhatsApp Note]:', e);
    }

    return NextResponse.json({ success: true, organization: newOrg });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 });
  }
}

// PATCH: Update BYOK infrastructure slots, branding, or WhatsApp channels
export async function PATCH(req: NextRequest) {
  if (!verifyFounderRequest(req)) {
    return NextResponse.json({ error: 'Unauthorized: Founder session required' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const {
      id,
      name,
      customDomain,
      mlaName,
      mlaDesignation,
      partyName,
      partyPrimaryColor,
      partySecondaryColor,
      constituencySlogan,
      whatsappGroupMla,
      whatsappGroupTown,
      infrastructureMode,
      customSupabaseUrl,
      customSupabaseAnonKey,
      customWhatsappPhoneNumberId,
      customWhatsappAccessToken,
      customZohoFolderId,
    } = body;

    if (!id) {
      return NextResponse.json({ error: 'Organization ID required' }, { status: 400 });
    }

    let nextSloganValue: string | undefined;
    if (constituencySlogan?.trim()) {
      const { data: existingOrg } = await supabaseAdmin
        .from('organizations')
        .select('constituency_slogan')
        .eq('id', id)
        .maybeSingle();

      const oldPrimary = extractPrimarySlogan(existingOrg?.constituency_slogan);
      const newPrimary = extractPrimarySlogan(constituencySlogan);
      const isAlreadyJson = String(existingOrg?.constituency_slogan || '').trim().startsWith('{');

      // Only call Gemini API if the slogan text actually changed or wasn't cached yet
      if (newPrimary !== oldPrimary || !isAlreadyJson) {
        nextSloganValue = await translateSloganToAllLanguages(newPrimary);
      }
    }

    const { data: updated, error } = await supabaseAdmin
      .from('organizations')
      .update({
        ...(name ? { name: name.trim() } : {}),
        custom_domain: customDomain?.trim() || null,
        ...(mlaName ? { mla_name: mlaName.trim() } : {}),
        ...(mlaDesignation ? { mla_designation: mlaDesignation.trim() } : {}),
        party_name: partyName?.trim() || null,
        ...(partyPrimaryColor ? { party_primary_color: partyPrimaryColor } : {}),
        ...(partySecondaryColor ? { party_secondary_color: partySecondaryColor } : {}),
        ...(nextSloganValue ? { constituency_slogan: nextSloganValue } : {}),
        whatsapp_group_mla: whatsappGroupMla?.trim() || null,
        whatsapp_group_town: whatsappGroupTown?.trim() || null,
        infrastructure_mode: infrastructureMode === 'DEDICATED_BYOK' ? 'DEDICATED_BYOK' : 'SHARED',
        custom_supabase_url: customSupabaseUrl?.trim() || null,
        custom_supabase_anon_key: customSupabaseAnonKey?.trim() || null,
        custom_whatsapp_phone_number_id: customWhatsappPhoneNumberId?.trim() || null,
        custom_whatsapp_access_token: customWhatsappAccessToken?.trim() || null,
        custom_zoho_folder_id: customZohoFolderId?.trim() || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, organization: updated });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 });
  }
}
