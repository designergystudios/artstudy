import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Copy,
  Check,
  Download,
  Database,
  Trash2,
  FileText,
  FileSpreadsheet,
} from 'lucide-react';
import setupSql from '../../supabase/setup_and_check.sql?raw';
import {
  ConnectionCheckResult,
  supabaseEnvDiagnostics,
  testSupabaseConnection,
} from '../lib/supabaseClient';
import { StudyResponse } from '../data/questionnaireSchema';
import {
  formatShortTimestamp,
  triggerFileDownload,
} from '../utils/csvAndStats';
import {
  assignSurveyNumbers,
  exportNumberedBatchCSV,
  exportSingleSurveyCSV,
  exportSingleSurveyPDF,
  getFirstSurvey,
} from '../utils/surveyExport';

interface AdminSettingsViewProps {
  adminToken: string;
  responses: StudyResponse[];
  onRequestClearAll: () => void;
}

export function AdminSettingsView({
  adminToken,
  responses,
  onRequestClearAll,
}: AdminSettingsViewProps) {
  const [result, setResult] = useState<ConnectionCheckResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [copied, setCopied] = useState(false);

  const runCheck = async () => {
    setChecking(true);
    try {
      const check = await testSupabaseConnection(adminToken);
      setResult(check);
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    void runCheck();
  }, [adminToken]);

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(setupSql);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  const stateLabel =
    checking
      ? 'Checking connection'
      : !result
      ? 'Not checked'
      : result.state === 'connected'
      ? 'Connected'
      : result.state === 'missing_setup'
      ? 'Connected — SQL setup needed'
      : result.state === 'permission_denied'
      ? 'Connected — access blocked'
      : result.state === 'not_configured'
      ? 'Not configured'
      : 'Connection failed';

  const stateColor =
    checking || !result
      ? 'text-[#5D6B78]'
      : result.state === 'connected'
      ? 'text-[#0F766E]'
      : result.state === 'missing_setup' || result.state === 'permission_denied'
      ? 'text-[#B45309]'
      : 'text-[#BE123C]';

  return (
    <div className="space-y-6">
      <section className="bg-white border border-[#D9E1E8] rounded-xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#E8EEF2]">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#EAF3F6] text-[#176B87] flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#172536]">
                Database Connection Status
              </h2>
              <p className="text-xs text-[#5D6B78] mt-0.5">
                Live verification of Supabase connection, stored admin password hash, and <span className="font-mono">public.study_responses</span>.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={checking}
            onClick={() => void runCheck()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#176B87] hover:bg-[#115269] disabled:bg-[#9FB1BE] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
            {checking ? 'Testing...' : 'Test Connection'}
          </button>
        </div>

        <dl className="divide-y divide-[#E8EEF2] mt-2">
          <div className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
            <dt className="text-[#5D6B78]">Connection status</dt>
            <dd className={`font-semibold inline-flex items-center gap-1.5 ${stateColor}`}>
              {result?.state === 'connected' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : result && !checking ? (
                <AlertCircle className="w-4 h-4 shrink-0" />
              ) : null}
              {stateLabel}
            </dd>
          </div>

          <div className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
            <dt className="text-[#5D6B78] font-mono text-xs">VITE_SUPABASE_URL</dt>
            <dd className="text-xs font-mono text-[#172536]">
              {supabaseEnvDiagnostics.hasUrl
                ? supabaseEnvDiagnostics.urlValid
                  ? `Configured (${supabaseEnvDiagnostics.maskedHost})`
                  : 'Invalid URL format'
                : 'Missing'}
            </dd>
          </div>

          <div className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
            <dt className="text-[#5D6B78] font-mono text-xs">VITE_SUPABASE_ANON_KEY</dt>
            <dd className="text-xs font-mono text-[#172536]">
              {supabaseEnvDiagnostics.hasAnonKey ? 'Configured (hidden)' : 'Missing'}
            </dd>
          </div>

          {typeof result?.passwordConfigured === 'boolean' && (
            <div className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
              <dt className="text-[#5D6B78]">Admin password in database</dt>
              <dd className={`text-xs font-semibold ${result.passwordConfigured ? 'text-[#0F766E]' : 'text-[#B45309]'}`}>
                {result.passwordConfigured ? 'Saved (bcrypt hash)' : 'Not saved yet'}
              </dd>
            </div>
          )}

          {typeof result?.rowCount === 'number' && (
            <div className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
              <dt className="text-[#5D6B78]">Rows in Supabase</dt>
              <dd className="font-mono text-xs font-semibold text-[#172536] tabular-nums">
                {result.rowCount}
              </dd>
            </div>
          )}

          {result && (
            <div className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
              <dt className="text-[#5D6B78]">Last checked</dt>
              <dd className="font-mono text-xs text-[#5D6B78] tabular-nums">
                {formatShortTimestamp(result.checkedAt)}
                {typeof result.latencyMs === 'number' ? ` · ${result.latencyMs} ms` : ''}
              </dd>
            </div>
          )}
        </dl>

        {result?.message && (
          <p className="mt-4 pt-4 border-t border-[#E8EEF2] text-sm text-[#172536] leading-relaxed">
            {result.message}
          </p>
        )}
      </section>

      <section className="bg-white border border-[#D9E1E8] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E8EEF2] flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#172536]">
              Supabase Schema & Admin Auth SQL
            </h2>
            <p className="text-xs text-[#5D6B78] mt-0.5">
              Run inside <strong>Supabase → SQL Editor → New Query</strong> to configure password auth, RLS policies, and protected Admin RPCs.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopySql()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#172536] bg-[#E8EEF2] hover:bg-[#DCE4EA] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#0F766E]" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy SQL'}
            </button>
            <button
              type="button"
              onClick={() =>
                triggerFileDownload(
                  setupSql,
                  'supabase_setup_and_check.sql',
                  'text/sql;charset=utf-8'
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#176B87] hover:bg-[#EAF3F6] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download .sql
            </button>
          </div>
        </div>

        <pre className="p-5 bg-[#F9FBFC] text-xs font-mono leading-relaxed text-[#172536] overflow-x-auto max-h-[380px]">
          <code>{setupSql}</code>
        </pre>
      </section>

      <section className="bg-white border border-[#D9E1E8] rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-[#172536]">
            Study Data Backup
          </h2>
          <p className="text-xs text-[#5D6B78] mt-0.5 font-mono tabular-nums">
            {responses.length} {responses.length === 1 ? 'survey' : 'surveys'} currently loaded
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {responses.length > 0 && (() => {
            const numMap = assignSurveyNumbers(responses);
            const first = getFirstSurvey(responses, numMap);
            if (!first) return null;
            return (
              <>
                <button
                  type="button"
                  onClick={() => exportSingleSurveyPDF(first.response, first.number)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#176B87] hover:bg-[#115269] rounded-lg transition-colors cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Survey #1 PDF
                </button>
                <button
                  type="button"
                  onClick={() => exportSingleSurveyCSV(first.response, first.number)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#172536] bg-[#E8EEF2] hover:bg-[#DCE4EA] rounded-lg transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Survey #1 CSV
                </button>
              </>
            );
          })()}

          <button
            type="button"
            disabled={responses.length === 0}
            onClick={() => exportNumberedBatchCSV(responses, assignSurveyNumbers(responses))}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#172536] bg-[#E8EEF2] hover:bg-[#DCE4EA] disabled:opacity-50 rounded-lg transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <Download className="w-3.5 h-3.5" />
            Export All CSV
          </button>

          <button
            type="button"
            disabled={responses.length === 0}
            onClick={onRequestClearAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#BE123C] hover:bg-[#FFF1F2] disabled:opacity-50 rounded-lg transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear all records
          </button>
        </div>
      </section>
    </div>
  );
}
