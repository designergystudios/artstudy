import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  SlidersHorizontal,
  X,
  Trash2,
  ExternalLink,
  Lock,
  LogOut,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import {
  FilterState,
  SectionId,
  STUDY_META,
  StudyResponse,
} from './data/questionnaireSchema';
import {
  applyFilters,
  buildSampleResponses,
} from './utils/csvAndStats';
import {
  assignSurveyNumbers,
  exportNumberedBatchCSV,
} from './utils/surveyExport';
import {
  broadcastSync,
  createSyncChannel,
  isOtherTabMessage,
  loadStoredResponses,
  saveStoredResponses,
  STORAGE_KEY,
  SyncMessage,
} from './utils/storageSync';
import {
  clearResponsesForAdmin,
  ConnectionCheckResult,
  deleteResponseForAdmin,
  insertResponsesToDb,
  isSupabaseConfigured,
  listResponsesForAdmin,
  logoutAdminInDb,
  testSupabaseConnection,
  verifyAdminSessionInDb,
} from './lib/supabaseClient';
import { FilterBar } from './components/FilterBar';
import { EmptyState } from './components/EmptyState';
import { OverviewView } from './components/OverviewView';
import { FactorAnalysisView } from './components/FactorAnalysisView';
import {
  LiveQuestionnaireForm,
  QuestionnaireEntryView,
} from './components/QuestionnaireEntryView';
import { ResponsesTableView } from './components/ResponsesTableView';
import { ResponseDrawer } from './components/ResponseDrawer';
import { AdminSettingsView } from './components/AdminSettingsView';
import { AdminLoginScreen } from './components/AdminLoginScreen';

type AdminViewId = 'summary' | 'analysis' | 'records' | 'add' | 'admin';

const ADMIN_TABS: { id: AdminViewId; label: string }[] = [
  { id: 'summary', label: 'Summary' },
  { id: 'analysis', label: 'Analysis' },
  { id: 'records', label: 'Records' },
  { id: 'add', label: 'Add Data' },
  { id: 'admin', label: 'Admin' },
];

export default function App() {
  const [responses, setResponses] = useState<StudyResponse[]>(() =>
    isSupabaseConfigured ? [] : loadStoredResponses()
  );

  // Admin session token lives strictly in React memory (never persisted in localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [showLogin, setShowLogin] = useState(false);
  const [loadingDb, setLoadingDb] = useState(false);
  const [dbStatus, setDbStatus] = useState<ConnectionCheckResult | null>(null);

  const [activeView, setActiveView] = useState<AdminViewId>('summary');
  const [activeSection, setActiveSection] = useState<SectionId>('A');
  const [entryMode, setEntryMode] = useState<'upload' | 'form' | 'original'>('upload');
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState<FilterState>({
    age: 'all',
    sex: 'all',
    residence: 'all',
    adherence: 'all',
  });
  const [selectedResponse, setSelectedResponse] = useState<StudyResponse | null>(null);
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [endUserSubmittedId, setEndUserSubmittedId] = useState<string | null>(null);

  const channelRef = useRef<BroadcastChannel | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const isAdmin = Boolean(adminToken);

  const showNotice = useCallback((text: string) => {
    setNotice(text);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 4500);
  }, []);

  const refreshFromSupabase = useCallback(
    async (token: string, announce = false) => {
      if (!isSupabaseConfigured) return;
      setLoadingDb(true);
      try {
        const res = await listResponsesForAdmin(token);
        if (!res.ok) {
          if (res.error?.toLowerCase().includes('unauthorized')) {
            setAdminToken(null);
            setSelectedResponse(null);
            setShowLogin(true);
            return;
          }
          showNotice(res.error || 'Could not refresh responses from Supabase.');
          return;
        }
        setResponses(res.rows);
        if (announce) {
          showNotice(`Synced ${res.rows.length} ${res.rows.length === 1 ? 'record' : 'records'} from Supabase.`);
        }
      } finally {
        setLoadingDb(false);
      }
    },
    [showNotice]
  );

  // When Admin signs in, verify session, check live database status, and fetch rows from Supabase
  useEffect(() => {
    if (!adminToken) {
      setDbStatus(null);
      return;
    }
    let active = true;
    const initAdmin = async () => {
      if (isSupabaseConfigured) {
        const valid = await verifyAdminSessionInDb(adminToken);
        if (!active) return;
        if (!valid) {
          setAdminToken(null);
          setSelectedResponse(null);
          setShowLogin(true);
          return;
        }
        await refreshFromSupabase(adminToken, false);
      }
      const status = await testSupabaseConnection(adminToken);
      if (active) setDbStatus(status);
    };
    void initAdmin();
    return () => {
      active = false;
    };
  }, [adminToken, refreshFromSupabase]);

  // Real-time cross-tab synchronization via BroadcastChannel + storage events
  useEffect(() => {
    const channel = createSyncChannel();
    channelRef.current = channel;

    const handleSync = () => {
      if (adminToken && isSupabaseConfigured) {
        void refreshFromSupabase(adminToken, false);
      } else if (!isSupabaseConfigured) {
        setResponses(loadStoredResponses());
      }
    };

    const handleChannelMessage = (event: MessageEvent<SyncMessage>) => {
      if (!isOtherTabMessage(event.data)) return;
      handleSync();
    };

    const handleStorageEvent = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      handleSync();
    };

    channel?.addEventListener('message', handleChannelMessage);
    window.addEventListener('storage', handleStorageEvent);

    return () => {
      channel?.removeEventListener('message', handleChannelMessage);
      channel?.close();
      window.removeEventListener('storage', handleStorageEvent);
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, [adminToken, refreshFromSupabase]);

  const handleAuthenticated = useCallback((token: string) => {
    setAdminToken(token);
    setShowLogin(false);
    setActiveView('summary');
  }, []);

  const handleSignOut = useCallback(async () => {
    const token = adminToken;
    setAdminToken(null);
    setSelectedResponse(null);
    setClearModalOpen(false);
    setShowFilters(false);
    setShowLogin(false);
    setNotice(null);
    if (isSupabaseConfigured) setResponses([]);
    if (token) await logoutAdminInDb(token);
  }, [adminToken]);

  const handleSubmitSingle = useCallback(
    async (record: StudyResponse): Promise<boolean> => {
      if (isSupabaseConfigured) {
        const res = await insertResponsesToDb([record]);
        if (!res.ok) {
          showNotice(`Could not save to Supabase: ${res.error}`);
          return false;
        }
        broadcastSync(channelRef.current, 'added', responses.length + 1);
        if (isAdmin) {
          setResponses((prev) => [record, ...prev]);
          showNotice(`Saved ${record.id} to Supabase.`);
        } else {
          setEndUserSubmittedId(record.id);
        }
        return true;
      }

      const next = [record, ...responses];
      setResponses(next);
      saveStoredResponses(next);
      broadcastSync(channelRef.current, 'added', next.length);
      if (isAdmin) {
        showNotice(`Added response ${record.id}.`);
      } else {
        setEndUserSubmittedId(record.id);
      }
      return true;
    },
    [responses, isAdmin, showNotice]
  );

  const handleImportBatch = useCallback(
    async (batch: StudyResponse[]) => {
      if (!isAdmin) return;
      if (isSupabaseConfigured) {
        const res = await insertResponsesToDb(batch);
        if (!res.ok) {
          showNotice(`Import failed: ${res.error}`);
          return;
        }
        setResponses((prev) => [...batch, ...prev]);
        broadcastSync(channelRef.current, 'batch_imported', responses.length + batch.length);
        showNotice(`Saved ${batch.length} ${batch.length === 1 ? 'response' : 'responses'} to Supabase.`);
        return;
      }

      const next = [...batch, ...responses];
      setResponses(next);
      saveStoredResponses(next);
      broadcastSync(channelRef.current, 'batch_imported', next.length);
      showNotice(`Imported ${batch.length} ${batch.length === 1 ? 'response' : 'responses'}.`);
    },
    [isAdmin, responses, showNotice]
  );

  const handleLoadSample = useCallback(async () => {
    if (!isAdmin) return;
    const sample = buildSampleResponses();
    await handleImportBatch(sample);
    setActiveView('summary');
  }, [isAdmin, handleImportBatch]);

  const handleClearSampleOnly = useCallback(async () => {
    if (!isAdmin) return;
    if (isSupabaseConfigured && adminToken) {
      const res = await clearResponsesForAdmin(adminToken, true);
      if (!res.ok) {
        showNotice(`Could not remove sample rows: ${res.error}`);
        return;
      }
    }
    const remaining = responses.filter((r) => r.source !== 'sample');
    setResponses(remaining);
    if (!isSupabaseConfigured) saveStoredResponses(remaining);
    broadcastSync(channelRef.current, 'deleted', remaining.length);
    showNotice('Removed sample preview rows.');
  }, [isAdmin, adminToken, responses, showNotice]);

  const handleDeleteRecord = useCallback(
    async (id: string) => {
      if (!isAdmin) return;
      if (isSupabaseConfigured && adminToken) {
        const res = await deleteResponseForAdmin(adminToken, id);
        if (!res.ok) {
          showNotice(`Delete failed: ${res.error}`);
          return;
        }
      }
      const next = responses.filter((r) => r.id !== id);
      setResponses(next);
      if (!isSupabaseConfigured) saveStoredResponses(next);
      broadcastSync(channelRef.current, 'deleted', next.length);
      setSelectedResponse(null);
      showNotice(`Deleted ${id}.`);
    },
    [isAdmin, adminToken, responses, showNotice]
  );

  const handleClearAll = useCallback(async () => {
    if (!isAdmin) return;
    if (isSupabaseConfigured && adminToken) {
      const res = await clearResponsesForAdmin(adminToken, false);
      if (!res.ok) {
        showNotice(`Could not clear records: ${res.error}`);
        return;
      }
    }
    setResponses([]);
    if (!isSupabaseConfigured) saveStoredResponses([]);
    broadcastSync(channelRef.current, 'cleared', 0);
    setSelectedResponse(null);
    setClearModalOpen(false);
    showNotice('Cleared all responses.');
  }, [isAdmin, adminToken, showNotice]);

  const surveyNumberMap = useMemo(
    () => assignSurveyNumbers(responses),
    [responses]
  );

  const filteredResponses = useMemo(
    () => applyFilters(responses, filters),
    [responses, filters]
  );

  const existingFingerprints = useMemo(
    () => new Set(responses.map((r) => r.fingerprint)),
    [responses]
  );

  const sampleCount = useMemo(
    () => responses.filter((r) => r.source === 'sample').length,
    [responses]
  );

  const activeFilterCount = [
    filters.age !== 'all',
    filters.sex !== 'all',
    filters.residence !== 'all',
    filters.adherence !== 'all',
  ].filter(Boolean).length;

  const openSection = (sectionId: SectionId) => {
    setActiveSection(sectionId);
    setActiveView('analysis');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openAddData = (mode: 'upload' | 'form' | 'original') => {
    setEntryMode(mode);
    setActiveView('add');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7F9] text-[#172536]">
      <header className="sticky top-0 z-30 h-16 bg-white border-b border-[#D9E1E8]">
        <div className="max-w-[1160px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => {
              setShowLogin(false);
              if (isAdmin) setActiveView('summary');
            }}
            className="font-display font-bold text-base tracking-tight text-[#172536] whitespace-nowrap shrink-0 cursor-pointer"
          >
            ART Adherence
          </button>

          {isAdmin ? (
            <nav className="flex items-center gap-1 sm:gap-6 overflow-x-auto" aria-label="Admin navigation">
              {ADMIN_TABS.map((tab) => {
                const active = activeView === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveView(tab.id)}
                    className={`relative py-2 px-2 sm:px-0 text-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'font-semibold text-[#176B87]'
                        : 'font-medium text-[#5D6B78] hover:text-[#172536]'
                    }`}
                  >
                    {tab.label}
                    {tab.id === 'records' && responses.length > 0 && (
                      <span className="ml-1.5 font-mono text-xs text-[#8696A5] tabular-nums">
                        {responses.length}
                      </span>
                    )}
                    {active && (
                      <span className="absolute left-0 right-0 bottom-0 h-0.5 bg-[#176B87] rounded-full" />
                    )}
                  </button>
                );
              })}
            </nav>
          ) : (
            <span className="hidden sm:inline text-xs font-medium text-[#5D6B78] whitespace-nowrap">
              {STUDY_META.facility}
            </span>
          )}

          <div className="flex items-center gap-2.5 shrink-0">
            {isAdmin ? (
              <>
                <button
                  type="button"
                  disabled={filteredResponses.length === 0}
                  onClick={() => exportNumberedBatchCSV(filteredResponses, surveyNumberMap)}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#172536] bg-[#E8EEF2] hover:bg-[#DCE4EA] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#172536] hover:bg-[#273B53] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setEndUserSubmittedId(null);
                  setShowLogin((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#176B87] hover:bg-[#115269] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                {showLogin ? 'Back to Survey' : 'Admin'}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1160px] mx-auto px-4 sm:px-6 py-7 space-y-6">
        {!isAdmin ? (
          showLogin ? (
            <AdminLoginScreen
              onAuthenticated={handleAuthenticated}
              onCancel={() => setShowLogin(false)}
            />
          ) : (
            <div className="max-w-4xl mx-auto space-y-6">
              {endUserSubmittedId && (
                <div
                  role="status"
                  className="bg-[#EAF3F6] border border-[#BBD8E2] rounded-xl px-5 py-4 flex items-start gap-3 text-sm text-[#172536]"
                >
                  <CheckCircle2 className="w-5 h-5 text-[#0F766E] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Thank you for completing the questionnaire.</p>
                    <p className="text-xs text-[#5D6B78] mt-1">
                      Your confidential response (<span className="font-mono">{endUserSubmittedId}</span>) has been saved.
                    </p>
                  </div>
                </div>
              )}

              <LiveQuestionnaireForm
                onSubmitSingle={handleSubmitSingle}
                isEndUser
              />
            </div>
          )
        ) : (
          <>
            {activeView === 'admin' ? (
              <div className="space-y-6">
                <div>
                  <h1 className="text-2xl font-bold text-[#172536] tracking-tight">
                    Admin & Database
                  </h1>
                  <p className="text-xs text-[#5D6B78] mt-1">
                    Check your Supabase connection, verify the stored admin password hash, and manage backups.
                  </p>
                </div>
                <AdminSettingsView
                  adminToken={adminToken!}
                  responses={responses}
                  onRequestClearAll={() => setClearModalOpen(true)}
                />
              </div>
            ) : (
              <>
                {responses.length > 0 && activeView !== 'add' && (
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <h1 className="text-2xl font-bold text-[#172536] tracking-tight">
                        {activeView === 'summary'
                          ? 'Study Summary'
                          : activeView === 'analysis'
                          ? 'Factor Analysis'
                          : 'All Responses'}
                      </h1>
                      <p className="text-xs text-[#5D6B78] mt-1 flex flex-wrap items-center gap-2">
                        <span>Admin Workspace · {STUDY_META.facility}</span>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => setActiveView('admin')}
                          className={`font-medium hover:underline cursor-pointer ${
                            dbStatus?.state === 'connected'
                              ? 'text-[#0F766E]'
                              : dbStatus?.state === 'not_configured' || dbStatus?.state === 'error'
                              ? 'text-[#BE123C]'
                              : 'text-[#176B87]'
                          }`}
                        >
                          Database:{' '}
                          {!dbStatus
                            ? 'Checking...'
                            : dbStatus.state === 'connected'
                            ? `Connected (${responses.length} ${responses.length === 1 ? 'survey' : 'surveys'})`
                            : dbStatus.state === 'missing_setup'
                            ? 'Setup SQL needed'
                            : dbStatus.state === 'not_configured'
                            ? 'Local only'
                            : 'Connection issue'}
                        </button>
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {isSupabaseConfigured && adminToken && (
                        <button
                          type="button"
                          disabled={loadingDb}
                          onClick={() => void refreshFromSupabase(adminToken, true)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#172536] bg-white border border-[#D9E1E8] hover:border-[#9FB1BE] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${loadingDb ? 'animate-spin' : ''}`} />
                          Refresh
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowFilters((v) => !v)}
                        className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          showFilters || activeFilterCount > 0
                            ? 'bg-[#EAF3F6] border-[#BBD8E2] text-[#176B87]'
                            : 'bg-white border-[#D9E1E8] text-[#172536] hover:border-[#9FB1BE]'
                        }`}
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
                      </button>
                    </div>
                  </div>
                )}

                {responses.length > 0 && activeView !== 'add' && showFilters && (
                  <FilterBar
                    filters={filters}
                    onChange={setFilters}
                    filteredCount={filteredResponses.length}
                    totalCount={responses.length}
                  />
                )}

                {sampleCount > 0 && (
                  <div className="bg-[#FFF8E8] border border-[#EBD198] rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#5B4110]">
                    <span>
                      Viewing {sampleCount} sample preview {sampleCount === 1 ? 'row' : 'rows'}. Remove before analysing real patient data.
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleClearSampleOnly()}
                      className="font-semibold text-[#172536] hover:underline whitespace-nowrap cursor-pointer"
                    >
                      Remove sample data
                    </button>
                  </div>
                )}

                {notice && (
                  <div
                    role="status"
                    className="bg-[#EAF3F6] border border-[#BBD8E2] rounded-xl px-4 py-2.5 flex items-center justify-between gap-3 text-xs font-medium text-[#172536]"
                  >
                    <span>{notice}</span>
                    <button
                      type="button"
                      onClick={() => setNotice(null)}
                      className="text-[#5D6B78] hover:text-[#172536] cursor-pointer"
                      aria-label="Dismiss message"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {activeView === 'add' ? (
                  <QuestionnaireEntryView
                    initialMode={entryMode}
                    existingFingerprints={existingFingerprints}
                    onSubmitSingle={handleSubmitSingle}
                    onImportBatch={(batch) => void handleImportBatch(batch)}
                  />
                ) : loadingDb && responses.length === 0 ? (
                  <div className="bg-white border border-[#D9E1E8] rounded-xl p-12 text-center text-sm text-[#5D6B78]">
                    Loading responses from Supabase...
                  </div>
                ) : responses.length === 0 ? (
                  <EmptyState
                    onOpenUpload={() => openAddData('upload')}
                    onOpenForm={() => openAddData('form')}
                    onLoadSample={() => void handleLoadSample()}
                  />
                ) : activeView === 'summary' ? (
                  <OverviewView
                    responses={filteredResponses}
                    allCount={responses.length}
                    onOpenSection={openSection}
                    onOpenRecords={() => setActiveView('records')}
                  />
                ) : activeView === 'analysis' ? (
                  <FactorAnalysisView
                    responses={filteredResponses}
                    activeSection={activeSection}
                    onChangeSection={setActiveSection}
                    onSelectResponse={setSelectedResponse}
                  />
                ) : (
                  <ResponsesTableView
                    responses={filteredResponses}
                    allResponses={responses}
                    numberMap={surveyNumberMap}
                    onSelectResponse={setSelectedResponse}
                  />
                )}
              </>
            )}
          </>
        )}
      </main>

      <footer className="max-w-[1160px] w-full mx-auto px-4 sm:px-6 py-6 border-t border-[#E8EEF2] text-xs text-[#5D6B78] flex flex-wrap items-center justify-between gap-3">
        <span>
          {isSupabaseConfigured
            ? 'Connected to Supabase database'
            : 'Saved locally in this browser'}
        </span>
        <div className="flex flex-wrap items-center gap-5">
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setActiveView('admin');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="text-[#176B87] hover:underline font-medium cursor-pointer"
            >
              Database connection status
            </button>
          )}
          <a
            href={STUDY_META.originalFormPath}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[#176B87] hover:underline font-medium"
          >
            Original questionnaire
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          {isAdmin && responses.length > 0 && (
            <button
              type="button"
              onClick={() => setClearModalOpen(true)}
              className="inline-flex items-center gap-1 hover:text-[#BE123C] transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear all data
            </button>
          )}
        </div>
      </footer>

      {isAdmin && (
        <ResponseDrawer
          response={selectedResponse}
          surveyNumber={selectedResponse ? surveyNumberMap.get(selectedResponse.id) : undefined}
          onClose={() => setSelectedResponse(null)}
          onDelete={(id) => void handleDeleteRecord(id)}
        />
      )}

      {isAdmin && clearModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#172536]/35"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm clearing all records"
          onClick={() => setClearModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white border border-[#D9E1E8] rounded-xl p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-bold text-[#172536] mb-2">
              Clear all stored responses?
            </h2>
            <p className="text-sm text-[#5D6B78] mb-6 leading-relaxed">
              This removes all {responses.length} {responses.length === 1 ? 'record' : 'records'} from {isSupabaseConfigured ? 'Supabase' : 'this browser'}. Export a CSV first if you want a backup.
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setClearModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-[#172536] bg-[#E8EEF2] hover:bg-[#DCE4EA] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleClearAll()}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#BE123C] hover:bg-[#9F1239] rounded-lg cursor-pointer"
              >
                Clear all
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
