import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

// Browser-safe client (for public queries respecting RLS)
export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Server-only administrative client (for closed auth verification & background automation)
export const supabaseAdmin = createClient(
  supabaseUrl,
  supabaseServiceKey || supabaseAnonKey,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }
);

/**
 * Resolves an organization identifier (UUID or slug) to its canonical UUID.
 */
export async function resolveOrganizationUuid(orgParam?: string | null): Promise<string | null> {
  if (!orgParam) return null;
  const trimmed = orgParam.trim();
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed)) {
    return trimmed;
  }
  const cleanSlug = trimmed.replace(/^org[_-]/i, '');
  const { data } = await supabaseAdmin
    .from('organizations')
    .select('id')
    .or(`slug.eq.${trimmed},slug.eq.org_${cleanSlug},slug.eq.${cleanSlug}`)
    .limit(1)
    .maybeSingle();
  return data?.id || null;
}
