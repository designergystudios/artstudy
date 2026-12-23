import React, { useEffect, useState } from 'react';
import { Lock, Eye, EyeOff, AlertCircle, ArrowLeft, ShieldCheck } from 'lucide-react';
import { STUDY_META } from '../data/questionnaireSchema';

interface AdminLoginScreenProps {
  onAuthenticated: (token: string, mode: 'env' | 'claimed') => void;
  onCancel: () => void;
}

type AuthMode = 'env' | 'claimed' | 'unset';

export function AdminLoginScreen({ onAuthenticated, onCancel }: AdminLoginScreenProps) {
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [mode, setMode] = useState<AuthMode>('env');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const fetchStatus = async () => {
      try {
        const res = await fetch('/api/admin/status', { cache: 'no-store' });
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          throw new Error('Admin sign-in service is unavailable.');
        }
        const data = (await res.json()) as { mode?: AuthMode };
        if (active && data.mode) setMode(data.mode);
      } catch {
        if (active) {
          setError('Could not reach the admin sign-in service. Please refresh or redeploy the app.');
        }
      } finally {
        if (active) setLoadingStatus(false);
      }
    };
    void fetchStatus();
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!password) {
      setError('Please enter a password.');
      return;
    }

    if (mode === 'unset') {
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
      const endpoint = mode === 'unset' ? '/api/admin/setup' : '/api/admin/login';
      const body =
        mode === 'unset' ? { password, confirmPassword } : { password };
      const res = await fetch(endpoint, {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setError('Sign-in service returned an unexpected response. Please redeploy the app.');
        return;
      }

      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        mode?: 'env' | 'claimed';
        error?: string;
      };

      if (!res.ok || !data.token) {
        setError(data.error || 'Sign-in failed. Please check your password.');
        return;
      }

      setPassword('');
      setConfirmPassword('');
      onAuthenticated(data.token, data.mode ?? (mode === 'unset' ? 'claimed' : mode));
    } catch {
      setError('Could not connect to the sign-in server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-140px)] flex items-center justify-center py-8">
      <div className="w-full max-w-md bg-white border border-[#D9E1E8] rounded-xl p-7 sm:p-8">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div className="w-10 h-10 rounded-lg bg-[#EAF3F6] text-[#176B87] flex items-center justify-center">
            {mode === 'unset' ? (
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

        {loadingStatus ? (
          <div className="py-10 text-center text-sm text-[#5D6B78]">
            Checking sign-in status...
          </div>
        ) : (
          <>
            <p className="text-xs font-medium text-[#176B87] mb-1.5">
              {STUDY_META.facility}
            </p>
            <h1 className="text-xl font-bold text-[#172536] mb-2">
              {mode === 'unset' ? 'Set Up Admin Password' : 'Admin Sign In'}
            </h1>
            <p className="text-sm text-[#5D6B78] leading-relaxed mb-6">
              {mode === 'unset'
                ? 'Choose the admin password to protect the Summary, Analysis, Records, and Export views. For permanent protection across restarts, also save ADMIN_PASSWORD in Settings → Secrets.'
                : 'Enter the admin password to unlock study Summary, Factor Analysis, participant Records, and data uploads.'}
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
                  {mode === 'unset' ? 'New admin password' : 'Password'}
                </label>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'unset' ? 'new-password' : 'current-password'}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    autoFocus
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder={mode === 'unset' ? 'Enter desired password' : 'Enter admin password'}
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

              {mode === 'unset' && (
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
                  : mode === 'unset'
                  ? 'Save Password & Enter Admin'
                  : 'Sign In to Admin'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
