import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  SlidersHorizontal,
  X,
  Trash2,
  ExternalLink,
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
  exportResponsesToCSV,
  triggerFileDownload,
} from './utils/csvAndStats';
import {
  broadcastSync,
  createSyncChannel,
  isOtherTabMessage,
  loadStoredResponses,
  saveStoredResponses,
  STORAGE_KEY,
  SyncMessage,
} from './utils/storageSync';
import { FilterBar } from './components/FilterBar';
import { EmptyState } from './components/EmptyState';
import { OverviewView } from './components/OverviewView';
import { FactorAnalysisView } from './components/FactorAnalysisView';
import { QuestionnaireEntryView } from './components/QuestionnaireEntryView';
import { ResponsesTableView } from './components/ResponsesTableView';
import { ResponseDrawer } from './components/ResponseDrawer';

type ViewId = 'summary' | 'analysis' | 'records' | 'add';

const NAV_TABS: { id: ViewId; label: string }[] = [
  { id: 'summary', label: 'Summary' },
  { id: 'analysis', label: 'Analysis' },
  { id: 'records', label: 'Records' },
  { id: 'add', label: 'Add Data' },
];

export default function App() {
  const [responses, setResponses] = useState<StudyResponse[]>(() => loadStoredResponses());
  const [activeView, setActiveView] = useState<ViewId>('summary');
  const [activeSection, setActiveSection] = useState<SectionId>('B');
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
  const channelRef = useRef<BroadcastChannel | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const showNotice = useCallback((text: string) => {
    setNotice(text);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 4000);
  }, []);

  // Real-time cross-tab synchronization via BroadcastChannel + storage events
  useEffect(() => {
    const channel = createSyncChannel();
    channelRef.current = channel;

    const handleChannelMessage = (event: MessageEvent<SyncMessage>) => {
      if (!isOtherTabMessage(event.data)) return;
      const latest = loadStoredResponses();
      setResponses(latest);
      showNotice(`Updated live from another tab (${latest.length} total).`);
    };

    const handleStorageEvent = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      const latest = loadStoredResponses();
      setResponses(latest);
      showNotice('Updated live from another browser tab.');
    };

    channel?.addEventListener('message', handleChannelMessage);
    window.addEventListener('storage', handleStorageEvent);

    return () => {
      channel?.removeEventListener('message', handleChannelMessage);
      channel?.close();
      window.removeEventListener('storage', handleStorageEvent);
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, [showNotice]);

  const persistAndBroadcast = useCallback(
    (next: StudyResponse[], eventType: SyncMessage['type']) => {
      setResponses(next);
      saveStoredResponses(next);
      broadcastSync(channelRef.current, eventType, next.length);
    },
    []
  );

  const handleSubmitSingle = useCallback(
    (record: StudyResponse) => {
      const next = [record, ...responses];
      persistAndBroadcast(next, 'added');
      showNotice(`Added response ${record.id}.`);
    },
    [responses, persistAndBroadcast, showNotice]
  );

  const handleImportBatch = useCallback(
    (batch: StudyResponse[]) => {
      const next = [...batch, ...responses];
      persistAndBroadcast(next, 'batch_imported');
      showNotice(`Imported ${batch.length} ${batch.length === 1 ? 'response' : 'responses'}.`);
    },
    [responses, persistAndBroadcast, showNotice]
  );

  const handleLoadSample = useCallback(() => {
    const sample = buildSampleResponses();
    const next = [...sample, ...responses];
    persistAndBroadcast(next, 'batch_imported');
    showNotice('Loaded 24 sample preview rows.');
    setActiveView('summary');
  }, [responses, persistAndBroadcast, showNotice]);

  const handleClearSampleOnly = useCallback(() => {
    const remaining = responses.filter((r) => r.source !== 'sample');
    persistAndBroadcast(remaining, 'deleted');
    showNotice('Removed sample preview rows.');
  }, [responses, persistAndBroadcast, showNotice]);

  const handleDeleteRecord = useCallback(
    (id: string) => {
      const next = responses.filter((r) => r.id !== id);
      persistAndBroadcast(next, 'deleted');
      setSelectedResponse(null);
      showNotice(`Deleted ${id}.`);
    },
    [responses, persistAndBroadcast, showNotice]
  );

  const handleClearAll = useCallback(() => {
    persistAndBroadcast([], 'cleared');
    setSelectedResponse(null);
    setClearModalOpen(false);
    showNotice('Cleared all local responses.');
  }, [persistAndBroadcast, showNotice]);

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
      {/* Simple 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 h-16 bg-white border-b border-[#D9E1E8]">
        <div className="max-w-[1160px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-6">
          {/* Brand */}
          <button
            type="button"
            onClick={() => setActiveView('summary')}
            className="font-display font-bold text-base tracking-tight text-[#172536] whitespace-nowrap shrink-0 cursor-pointer"
          >
            ART Adherence
          </button>

          {/* 4 Simple Tabs */}
          <nav className="flex items-center gap-1 sm:gap-6 overflow-x-auto" aria-label="Main navigation">
            {NAV_TABS.map((tab) => {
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

          {/* 1 Primary Action */}
          <button
            type="button"
            disabled={filteredResponses.length === 0}
            onClick={() =>
              triggerFileDownload(
                exportResponsesToCSV(filteredResponses),
                `ART_adherence_study_${new Date().toISOString().slice(0, 10)}.csv`,
                'text/csv;charset=utf-8'
              )
            }
            className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#176B87] hover:bg-[#115269] disabled:bg-[#C7D3DC] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1160px] mx-auto px-4 sm:px-6 py-7 space-y-6">
        {/* Clean Contextual Heading Row */}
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
              <p className="text-xs text-[#5D6B78] mt-1">
                {STUDY_META.facility} · {STUDY_META.location}
              </p>
            </div>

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
        )}

        {/* Collapsible Filter Drawer (keeps page uncluttered by default) */}
        {responses.length > 0 && activeView !== 'add' && showFilters && (
          <FilterBar
            filters={filters}
            onChange={setFilters}
            filteredCount={filteredResponses.length}
            totalCount={responses.length}
          />
        )}

        {/* Sample Preview Banner */}
        {sampleCount > 0 && (
          <div className="bg-[#FFF8E8] border border-[#EBD198] rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#5B4110]">
            <span>
              Viewing {sampleCount} sample preview {sampleCount === 1 ? 'row' : 'rows'}. Remove before analysing real patient data.
            </span>
            <button
              type="button"
              onClick={handleClearSampleOnly}
              className="font-semibold text-[#172536] hover:underline whitespace-nowrap cursor-pointer"
            >
              Remove sample data
            </button>
          </div>
        )}

        {/* Quiet Inline Confirmation */}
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

        {/* Active View */}
        {activeView === 'add' ? (
          <QuestionnaireEntryView
            initialMode={entryMode}
            existingFingerprints={existingFingerprints}
            onSubmitSingle={handleSubmitSingle}
            onImportBatch={handleImportBatch}
          />
        ) : responses.length === 0 ? (
          <EmptyState
            onOpenUpload={() => openAddData('upload')}
            onOpenForm={() => openAddData('form')}
            onLoadSample={handleLoadSample}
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
            onSelectResponse={setSelectedResponse}
          />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="max-w-[1160px] w-full mx-auto px-4 sm:px-6 py-6 border-t border-[#E8EEF2] text-xs text-[#5D6B78] flex flex-wrap items-center justify-between gap-3">
        <span>Saved locally in this browser · syncs live across open tabs</span>
        <div className="flex items-center gap-5">
          <a
            href={STUDY_META.originalFormPath}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[#176B87] hover:underline font-medium"
          >
            Original questionnaire
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          {responses.length > 0 && (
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

      {/* Record Detail Slide-Over */}
      <ResponseDrawer
        response={selectedResponse}
        onClose={() => setSelectedResponse(null)}
        onDelete={handleDeleteRecord}
      />

      {/* Clear All Confirmation Modal */}
      {clearModalOpen && (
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
              This removes all {responses.length} {responses.length === 1 ? 'record' : 'records'} from this browser. Export a CSV first if you want a backup.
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
                onClick={handleClearAll}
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
