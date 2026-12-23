import { useState } from 'react';
import { X, Trash2 } from 'lucide-react';
import {
  QUESTIONS,
  SECTIONS,
  StudyResponse,
} from '../data/questionnaireSchema';
import { formatShortTimestamp } from '../utils/csvAndStats';

interface ResponseDrawerProps {
  response: StudyResponse | null;
  onClose: () => void;
  onDelete: (id: string) => void;
}

export function ResponseDrawer({ response, onClose, onDelete }: ResponseDrawerProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!response) return null;

  const handleClose = () => {
    setConfirmDelete(false);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#172536]/30 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Response details ${response.id}`}
      onClick={handleClose}
    >
      <div
        className="w-full max-w-xl bg-white h-full border-l border-[#D9E1E8] flex flex-col shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E8EEF2] flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-xs font-medium text-[#176B87]">
              {response.id}
            </p>
            <h2 className="text-lg font-bold text-[#172536] mt-0.5">
              Participant Record
            </h2>
            <p className="text-xs text-[#5D6B78] mt-1">
              {formatShortTimestamp(response.submittedAt)} ·{' '}
              {response.source === 'csv'
                ? `CSV (${response.sourceLabel || 'Uploaded file'})`
                : response.source === 'sample'
                ? 'Synthetic preview dataset'
                : 'Live questionnaire entry'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close detail drawer"
            className="p-2 text-[#5D6B78] hover:text-[#172536] hover:bg-[#F4F7F9] rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-7">
          {SECTIONS.map((section) => {
            const sectionQs = QUESTIONS.filter((q) => q.section === section.id);
            return (
              <section key={section.id}>
                <h3 className="text-xs font-semibold text-[#176B87] pb-2 border-b border-[#E8EEF2] mb-2">
                  {section.code}: {section.title}
                </h3>
                <dl className="divide-y divide-[#F0F4F7]">
                  {sectionQs.map((q) => {
                    const val = response.answers[q.key];
                    const otherVal = q.otherKey ? response.answers[q.otherKey] : undefined;
                    return (
                      <div key={q.key} className="py-2.5 flex items-baseline justify-between gap-4 text-sm">
                        <dt className="text-[#5D6B78] text-xs leading-snug max-w-[56%]">
                          {q.shortLabel}
                        </dt>
                        <dd className="text-[#172536] font-medium text-right text-xs leading-snug max-w-[44%] break-words">
                          {val || <span className="text-[#94A3B8] font-normal">Not answered</span>}
                          {otherVal ? (
                            <span className="block text-[#5D6B78] font-normal mt-0.5">
                              ({otherVal})
                            </span>
                          ) : null}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              </section>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#E8EEF2] bg-[#F9FBFC] flex items-center justify-between gap-4">
          {confirmDelete ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#5D6B78]">Delete this record?</span>
              <button
                type="button"
                onClick={() => {
                  onDelete(response.id);
                  setConfirmDelete(false);
                }}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-[#BE123C] hover:bg-[#9F1239] rounded-md cursor-pointer"
              >
                Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-3 py-1.5 text-xs font-medium text-[#5D6B78] hover:text-[#172536] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#BE123C] hover:bg-[#FFF1F2] rounded-lg transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete record
            </button>
          )}
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 text-xs font-semibold text-[#172536] bg-[#E8EEF2] hover:bg-[#DCE4EA] rounded-lg transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
