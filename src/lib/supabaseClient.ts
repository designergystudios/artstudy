import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { QuestionnaireAnswers, StudyResponse } from '../data/questionnaireSchema';

export type ConnectionState =
  | 'not_configured'
  | 'checking'
  | 'connected'
  | 'missing_setup'
  | 'permission_denied'
  | 'error';

export interface SupabaseEnvDiagnostics {
  hasUrl: boolean;
  hasAnonKey: boolean;
  urlValid: boolean;
  maskedHost: string | null;
}

export interface ConnectionCheckResult {
  state: ConnectionState;
  message: string;
  checkedAt: string;
  passwordConfigured?: boolean;
  rowCount?: number;
  latencyMs?: number;
}

function readCleanEnv(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

const rawUrl = readCleanEnv(import.meta.env.VITE_SUPABASE_URL);
const rawAnonKey = readCleanEnv(import.meta.env.VITE_SUPABASE_ANON_KEY);

function parseValidSupabaseUrl(candidate: string): URL | null {
  if (!candidate) return null;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (!parsed.hostname) return null;
    return parsed;
  } catch {
    return null;
  }
}

const parsedUrl = parseValidSupabaseUrl(rawUrl);

function maskHostname(url: URL | null): string | null {
  if (!url) return null;
  const host = url.hostname;
  const firstDot = host.indexOf('.');
  if (firstDot <= 4) return host;
  return `${host.slice(0, 4)}***${host.slice(firstDot)}`;
}

export const supabaseEnvDiagnostics: SupabaseEnvDiagnostics = {
  hasUrl: rawUrl.length > 0,
  hasAnonKey: rawAnonKey.length > 0,
  urlValid: parsedUrl !== null,
  maskedHost: maskHostname(parsedUrl),
};

export const isSupabaseConfigured =
  supabaseEnvDiagnostics.hasUrl &&
  supabaseEnvDiagnostics.hasAnonKey &&
  supabaseEnvDiagnostics.urlValid;

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(parsedUrl!.toString(), rawAnonKey, {
      auth: { persistSession: false },
    })
  : null;

interface DbResponseRow {
  id: string;
  submitted_at: string;
  source: StudyResponse['source'];
  source_label: string | null;
  fingerprint: string;
  answers: QuestionnaireAnswers;
}

function mapDbRowToResponse(row: DbResponseRow): StudyResponse {
  return {
    id: row.id,
    submittedAt: row.submitted_at,
    source: row.source,
    sourceLabel: row.source_label ?? undefined,
    fingerprint: row.fingerprint,
    answers: row.answers ?? {},
  };
}

function mapResponseToDbRow(r: StudyResponse) {
  return {
    id: r.id,
    submitted_at: r.submittedAt,
    source: r.source,
    source_label: r.sourceLabel ?? null,
    fingerprint: r.fingerprint,
    answers: r.answers,
  };
}

export async function testSupabaseConnection(
  adminToken?: string | null
): Promise<ConnectionCheckResult> {
  const checkedAt = new Date().toISOString();

  if (!supabaseEnvDiagnostics.hasUrl || !supabaseEnvDiagnostics.hasAnonKey) {
    return {
      state: 'not_configured',
      message:
        'Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in Settings → Secrets. Rebuild or redeploy after adding them.',
      checkedAt,
    };
  }

  if (!supabaseEnvDiagnostics.urlValid || !supabase) {
    return {
      state: 'error',
      message:
        'VITE_SUPABASE_URL is not a valid https:// project URL. Check Project Settings → Data API in Supabase.',
      checkedAt,
    };
  }

  const startedAt = performance.now();

  try {
    const { data, error, status } = await supabase.rpc('get_admin_status');
    const latencyMs = Math.round(performance.now() - startedAt);

    if (error) {
      const code = error.code || '';
      const msgLower = (error.message || '').toLowerCase();

      if (
        code === 'PGRST202' ||
        msgLower.includes('could not find the function') ||
        msgLower.includes('does not exist')
      ) {
        return {
          state: 'missing_setup',
          message:
            'Supabase is reachable, but the admin auth SQL functions are missing. Run the updated SQL script below in Supabase → SQL Editor.',
          checkedAt,
          latencyMs,
        };
      }

      if (status === 401 || msgLower.includes('invalid api key') || msgLower.includes('jwt')) {
        return {
          state: 'error',
          message:
            'Supabase rejected VITE_SUPABASE_ANON_KEY. Double-check you copied the anon / publishable key.',
          checkedAt,
          latencyMs,
        };
      }

      return {
        state: 'error',
        message: error.message || 'Unexpected error communicating with Supabase.',
        checkedAt,
        latencyMs,
      };
    }

    const passwordConfigured = Boolean(
      data && typeof data === 'object' && (data as { configured?: boolean }).configured
    );

    let rowCount: number | undefined;
    if (adminToken) {
      const listRes = await supabase.rpc('admin_list_responses', {
        session_token: adminToken,
      });
      if (!listRes.error && Array.isArray(listRes.data)) {
        rowCount = listRes.data.length;
      }
    }

    return {
      state: 'connected',
      passwordConfigured,
      rowCount,
      latencyMs,
      checkedAt,
      message: passwordConfigured
        ? `Connected to Supabase. Admin password hash is stored in the database${
            typeof rowCount === 'number' ? ` (${rowCount} ${rowCount === 1 ? 'row' : 'rows'})` : ''
          }.`
        : 'Connected to Supabase. Run the password setup step or use the login screen to store the admin password.',
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - startedAt);
    const detail = err instanceof Error ? err.message : 'Network error';
    return {
      state: 'error',
      message: `Could not reach Supabase (${detail}). Confirm VITE_SUPABASE_URL is correct and the project is active.`,
      checkedAt,
      latencyMs,
    };
  }
}

export async function fetchAdminStatusFromDb(): Promise<{
  configured: boolean;
  ready: boolean;
  error?: string;
}> {
  if (!supabase) {
    return {
      configured: false,
      ready: false,
      error: 'Supabase environment variables are not configured for this build.',
    };
  }

  const { data, error } = await supabase.rpc('get_admin_status');
  if (error) {
    const msgLower = (error.message || '').toLowerCase();
    if (error.code === 'PGRST202' || msgLower.includes('could not find the function')) {
      return {
        configured: false,
        ready: false,
        error: 'Run the updated Admin Auth SQL script inside Supabase → SQL Editor first.',
      };
    }
    return {
      configured: false,
      ready: false,
      error: error.message || 'Could not reach Supabase.',
    };
  }

  const configured = Boolean(
    data && typeof data === 'object' && (data as { configured?: boolean }).configured
  );
  return { configured, ready: true };
}

export async function setupAdminPasswordInDb(
  newPassword: string
): Promise<{ ok: boolean; token?: string; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' };
  const { data, error } = await supabase.rpc('setup_admin_password', {
    new_password: newPassword,
  });
  if (error) return { ok: false, error: error.message || 'Setup failed.' };
  const payload = (data ?? {}) as { ok?: boolean; token?: string; error?: string };
  return { ok: Boolean(payload.ok), token: payload.token, error: payload.error };
}

export async function loginAdminInDb(
  password: string
): Promise<{ ok: boolean; token?: string; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase is not configured.' };
  const { data, error } = await supabase.rpc('admin_login', {
    candidate: password,
  });
  if (error) return { ok: false, error: error.message || 'Sign-in failed.' };
  const payload = (data ?? {}) as { ok?: boolean; token?: string; error?: string };
  return { ok: Boolean(payload.ok), token: payload.token, error: payload.error };
}

export async function verifyAdminSessionInDb(token: string): Promise<boolean> {
  if (!supabase || !token) return false;
  const { data, error } = await supabase.rpc('verify_admin_session', {
    session_token: token,
  });
  if (error) return false;
  return Boolean(data);
}

export async function logoutAdminInDb(token: string): Promise<void> {
  if (!supabase || !token) return;
  try {
    await supabase.rpc('admin_logout', { session_token: token });
  } catch {
    // Ignore logout transport failures after clearing local memory
  }
}

export async function insertResponsesToDb(
  items: StudyResponse[]
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase || items.length === 0) return { ok: false, error: 'Supabase not configured.' };
  const { error } = await supabase
    .from('study_responses')
    .insert(items.map(mapResponseToDbRow));
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function listResponsesForAdmin(
  token: string
): Promise<{ ok: boolean; rows: StudyResponse[]; error?: string }> {
  if (!supabase) return { ok: false, rows: [], error: 'Supabase not configured.' };
  const { data, error } = await supabase.rpc('admin_list_responses', {
    session_token: token,
  });
  if (error) return { ok: false, rows: [], error: error.message };
  const rows = Array.isArray(data)
    ? (data as DbResponseRow[]).map(mapDbRowToResponse)
    : [];
  return { ok: true, rows };
}

export async function deleteResponseForAdmin(
  token: string,
  responseId: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured.' };
  const { error } = await supabase.rpc('admin_delete_response', {
    session_token: token,
    response_id: responseId,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function clearResponsesForAdmin(
  token: string,
  onlySample = false
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured.' };
  const { error } = await supabase.rpc('admin_clear_responses', {
    session_token: token,
    only_sample: onlySample,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
