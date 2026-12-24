import React, { useEffect, useState } from 'react';
import { Lock, Eye, EyeOff, AlertCircle, ArrowLeft, ShieldCheck, Copy, Check } from 'lucide-react';
import setupSql from '../../supabase/setup_and_check.sql?raw';
import { STUDY_META } from '../data/questionnaireSchema';
import {
  fetchAdminStatusFromDb,
  loginAdminInDb,
  setupAdminPasswordInDb,
} from '../lib/supabaseClient';

interface AdminLoginScreenProps {
  onAuthenticated: (token: string) => void;
  onCancel: () => void;
}

export function AdminLoginScreen({ onAuthenticated, onCancel }: AdminLoginScreenProps) {
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedSql, setCopiedSql] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const status = await fetchAdminStatusFromDb();
      if (!active) return;
      setReady(status.ready);
      setConfigured(status.configured);
      if (!status.ready && status.error) setError(status.error);
      setLoading(false);
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(setupSql);
      setCopiedSql(true);
      window.setTimeout(() => setCopiedSql(false), 2200);
    } catch {
      setCopiedSql(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!password) {
      setError('Please enter the admin password.');
      return;
    }

    if (!configured) {
      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = configured
        ? await loginAdminInDb(password)
        : await setupAdminPasswordInDb(password);

      if (!res.ok || !res.token) {
        setError(res.error || 'Incorrect admin password.');
        return;
      }

      setPassword('');
      setConfirmPassword('');
      onAuthenticated(res.token);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-140px)] flex items-center justify-center py-8">
      <div className="w-full max-w-md bg-white border border-[#D9E1E8] rounded-xl p-7 sm:p-8">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div className="w-10 h-10 rounded-lg bg-[#EAF3F6] text-[#176B87] flex items-center justify-center">
            {!configured && ready ? (
              <ShieldCheck className="w-5 h-5" />
            ) : (
              <Lock className="w-5 h-5" />
            )}
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5D6B78] hover:text-[#172536] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to survey
          </button>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-[#5D6B78]">
            Connecting to database...
          </div>
        ) : !ready ? (
          <div className="space-y-4">
            <h1 className="text-xl font-bold text-[#172536]">Admin Setup Required</h1>
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-lg bg-[#FFF1F2] border border-[#FECDD3] text-xs font-medium text-[#BE123C] flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error || 'Database auth functions are not ready yet.'}</span>
            </div>
            <p className="text-xs text-[#5D6B78] leading-relaxed">
              Copy the SQL script below and run it in <strong>Supabase → SQL Editor → New Query</strong>, then reload this page.
            </p>
            <button
              type="button"
              onClick={() => void handleCopySql()}
              className="w-full h-10 inline-flex items-center justify-center gap-2 text-xs font-semibold text-white bg-[#176B87] hover:bg-[#115269] rounded-lg transition-colors cursor-pointer"
            >
              {copiedSql ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copiedSql ? 'SQL Copied to Clipboard' : 'Copy Supabase Setup SQL'}
            </button>
          </div>
        ) : (
          <>
            <p className="text-xs font-medium text-[#176B87] mb-1.5">
              {STUDY_META.facility}
            </p>
            <h1 className="text-xl font-bold text-[#172536] mb-2">
              {configured ? 'Admin Sign In' : 'Set Admin Password'}
            </h1>
            <p className="text-sm text-[#5D6B78] leading-relaxed mb-6">
              {configured
                ? 'Enter the admin password to view Summary, Analysis, Records, and database settings. No email required.'
                : 'No admin password is saved in Supabase yet. Choose your admin password to store it securely as an encrypted hash in the database.'}
            </p>

            {error && (
              <div
                role="alert"
                className="mb-5 px-3.5 py-2.5 rounded-lg bg-[#FFF1F2] border border-[#FECDD3] text-xs font-medium text-[#BE123C] flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="admin-password"
                  className="block text-xs font-semibold text-[#172536] mb-1.5"
                >
                  {configured ? 'Password' : 'New admin password'}
                </label>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={configured ? 'current-password' : 'new-password'}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    autoFocus
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder={configured ? 'Enter admin password' : 'Choose admin password'}
                    className="w-full h-11 pl-3.5 pr-11 text-sm bg-white border border-[#C7D3DC] rounded-lg text-[#172536] placeholder:text-[#8696A5] focus:outline-none focus:ring-2 focus:ring-[#176B87]/25 focus:border-[#176B87]"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#5D6B78] hover:text-[#172536] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {!configured && (
                <div>
                  <label
                    htmlFor="admin-password-confirm"
                    className="block text-xs font-semibold text-[#172536] mb-1.5"
                  >
                    Confirm password
                  </label>
                  <input
                    id="admin-password-confirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Re-enter password"
                    className="w-full h-11 px-3.5 text-sm bg-white border border-[#C7D3DC] rounded-lg text-[#172536] placeholder:text-[#8696A5] focus:outline-none focus:ring-2 focus:ring-[#176B87]/25 focus:border-[#176B87]"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 text-sm font-semibold text-white bg-[#176B87] hover:bg-[#115269] disabled:bg-[#9FB1BE] rounded-lg transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                {submitting
                  ? 'Verifying...'
                  : configured
                  ? 'Sign In'
                  : 'Save Password & Sign In'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
