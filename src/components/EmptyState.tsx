import { FileSpreadsheet, ClipboardList, Database, ExternalLink } from 'lucide-react';
import { STUDY_META } from '../data/questionnaireSchema';

interface EmptyStateProps {
  onOpenUpload: () => void;
  onOpenForm: () => void;
  onLoadSample: () => void;
}

export function EmptyState({ onOpenUpload, onOpenForm, onLoadSample }: EmptyStateProps) {
  return (
    <div className="bg-white border border-[#D9E1E8] rounded-xl px-6 py-12 md:px-12 md:py-16">
      <div className="max-w-2xl">
        <p className="text-xs font-medium text-[#176B87] mb-3">
          {STUDY_META.facility} · {STUDY_META.location}
        </p>
        <h2 className="text-2xl md:text-3xl font-bold text-[#172536] tracking-tight mb-3">
          No questionnaire responses recorded yet
        </h2>
        <p className="text-[15px] leading-relaxed text-[#5D6B78] mb-8 max-w-xl">
          Upload one or more CSV exports from the attached ART Adherence Questionnaire, or enter a response directly in the live form. Charts, factor distributions, and the response table update instantaneously in real time across open tabs in this browser.
        </p>

        <div className="flex flex-wrap items-center gap-3 mb-8">
          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#176B87] hover:bg-[#115269] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#176B87]/40"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Upload CSV Responses
          </button>

          <button
            type="button"
            onClick={onOpenForm}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#172536] bg-[#E8EEF2] hover:bg-[#DCE4EA] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#176B87]/30"
          >
            <ClipboardList className="w-4 h-4" />
            Fill Questionnaire
          </button>

          <button
            type="button"
            onClick={onLoadSample}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#176B87] hover:bg-[#EAF3F6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Database className="w-4 h-4" />
            Preview with Sample Data (24 rows)
          </button>
        </div>

        <div className="pt-6 border-t border-[#E8EEF2] flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#5D6B78]">
          <span>Local-only storage in this browser (no external transmission)</span>
          <span aria-hidden="true">·</span>
          <a
            href={STUDY_META.originalFormPath}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[#176B87] hover:underline font-medium"
          >
            Open attached HTML questionnaire
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}
