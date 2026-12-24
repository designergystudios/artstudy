import React, { useEffect, useRef, useState } from 'react';
import {
  Upload,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  ExternalLink,
  Download,
  ClipboardList,
  Save,
  Trash2,
  Send,
} from 'lucide-react';
import {
  ALL_CSV_HEADERS,
  BIO_FIELDS,
  QuestionnaireAnswers,
  QUESTIONS,
  SECTIONS,
  STUDY_META,
  StudyResponse,
} from '../data/questionnaireSchema';
import {
  createResponseRecord,
  ParsedCSVResult,
  parseQuestionnaireCSV,
  triggerFileDownload,
} from '../utils/csvAndStats';
import {
  clearFormDraft,
  loadFormDraft,
  saveFormDraft,
} from '../utils/storageSync';
import { computeAgeFromDob } from '../utils/surveyExport';

interface QuestionnaireEntryViewProps {
  initialMode?: 'upload' | 'form' | 'original';
  existingFingerprints: Set<string>;
  onSubmitSingle: (response: StudyResponse) => Promise<boolean> | boolean | void;
  onImportBatch: (responses: StudyResponse[]) => void;
}

export function QuestionnaireEntryView({
  initialMode = 'upload',
  existingFingerprints,
  onSubmitSingle,
  onImportBatch,
}: QuestionnaireEntryViewProps) {
  const [mode, setMode] = useState<'upload' | 'form' | 'original'>(initialMode);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          className="inline-flex items-center gap-1 p-1 bg-[#E8EEF2] rounded-lg"
          role="tablist"
          aria-label="Data upload mode"
        >
          <button
            role="tab"
            type="button"
            aria-selected={mode === 'upload'}
            onClick={() => setMode('upload')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'upload'
                ? 'bg-white text-[#172536] shadow-xs'
                : 'text-[#5D6B78] hover:text-[#172536]'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Upload CSV Files
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={mode === 'form'}
            onClick={() => setMode('form')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'form'
                ? 'bg-white text-[#172536] shadow-xs'
                : 'text-[#5D6B78] hover:text-[#172536]'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            Fill Questionnaire
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={mode === 'original'}
            onClick={() => setMode('original')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'original'
                ? 'bg-white text-[#172536] shadow-xs'
                : 'text-[#5D6B78] hover:text-[#172536]'
            }`}
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Attached HTML Form
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            const header = ALL_CSV_HEADERS.map((h) => `"${h}"`).join(',');
            triggerFileDownload(
              `\ufeff${header}\r\n`,
              'ART_adherence_CSV_template.csv',
              'text/csv;charset=utf-8'
            );
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#176B87] hover:bg-[#EAF3F6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Download blank CSV template
        </button>
      </div>

      {mode === 'upload' && (
        <CsvUploadPanel
          existingFingerprints={existingFingerprints}
          onImportBatch={onImportBatch}
        />
      )}

      {mode === 'form' && (
        <LiveQuestionnaireForm onSubmitSingle={onSubmitSingle} />
      )}

      {mode === 'original' && <OriginalHtmlViewer />}
    </div>
  );
}

interface CsvUploadPanelProps {
  existingFingerprints: Set<string>;
  onImportBatch: (responses: StudyResponse[]) => void;
}

function CsvUploadPanel({ existingFingerprints, onImportBatch }: CsvUploadPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [parsedFiles, setParsedFiles] = useState<ParsedCSVResult[]>([]);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setStatusMessage(null);
    const results: ParsedCSVResult[] = [];

    for (const file of Array.from(fileList)) {
      try {
        const text = await file.text();
        results.push(parseQuestionnaireCSV(text, file.name));
      } catch {
        results.push({
          fileName: file.name,
          responses: [],
          matchedColumns: [],
          ignoredColumns: [],
          error: 'Could not read file contents.',
        });
      }
    }

    setParsedFiles(results);
  };

  const allCandidates = parsedFiles.flatMap((f) => f.responses);
  const seenInBatch = new Set<string>();
  const uniqueToImport: StudyResponse[] = [];
  let duplicateCount = 0;

  for (const r of allCandidates) {
    const isDup = existingFingerprints.has(r.fingerprint) || seenInBatch.has(r.fingerprint);
    if (isDup && skipDuplicates) {
      duplicateCount += 1;
      continue;
    }
    seenInBatch.add(r.fingerprint);
    uniqueToImport.push(r);
  }

  const handleConfirmImport = () => {
    if (uniqueToImport.length === 0) return;
    onImportBatch(uniqueToImport);
    setStatusMessage(
      `Imported ${uniqueToImport.length} ${uniqueToImport.length === 1 ? 'response' : 'responses'} into the live dashboard${
        duplicateCount > 0 ? ` (${duplicateCount} duplicate skipped)` : ''
      }.`
    );
    setParsedFiles([]);
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div className="space-y-6">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={`bg-white border-2 border-dashed rounded-xl px-6 py-12 text-center transition-colors ${
          isDragging ? 'border-[#176B87] bg-[#EAF3F6]/50' : 'border-[#C7D3DC]'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          multiple
          className="hidden"
          onChange={(e) => void handleFiles(e.target.files)}
        />
        <div className="mx-auto w-11 h-11 rounded-full bg-[#EAF3F6] text-[#176B87] flex items-center justify-center mb-4">
          <Upload className="w-5 h-5" />
        </div>
        <h3 className="text-base font-semibold text-[#172536] mb-1">
          Drop CSV response files here
        </h3>
        <p className="text-sm text-[#5D6B78] max-w-md mx-auto mb-5">
          Accepts single-response CSV exports directly from the attached ART Adherence Questionnaire or multi-row study CSV files with matching <span className="font-mono text-xs">Q1_Age</span>–<span className="font-mono text-xs">Q30_Suggestions</span> headers.
        </p>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#176B87] hover:bg-[#115269] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Browse CSV files
        </button>
      </div>

      {statusMessage && (
        <div className="bg-[#EAF3F6] border border-[#BBD8E2] rounded-xl px-5 py-3.5 flex items-center gap-3 text-sm text-[#172536]">
          <CheckCircle2 className="w-4 h-4 text-[#0F766E] shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {parsedFiles.length > 0 && (
        <section className="bg-white border border-[#D9E1E8] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E8EEF2] flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-[#172536]">
                Import Preview ({parsedFiles.length} {parsedFiles.length === 1 ? 'file' : 'files'})
              </h3>
              <p className="text-xs text-[#5D6B78] mt-0.5 font-mono tabular-nums">
                {allCandidates.length} parsed · {uniqueToImport.length} ready to import
                {duplicateCount > 0 ? ` · ${duplicateCount} duplicates skipped` : ''}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#172536] cursor-pointer">
                <input
                  type="checkbox"
                  checked={skipDuplicates}
                  onChange={(e) => setSkipDuplicates(e.target.checked)}
                  className="w-4 h-4 accent-[#176B87] rounded cursor-pointer"
                />
                Skip exact duplicates
              </label>
              <button
                type="button"
                onClick={() => setParsedFiles([])}
                className="px-3 py-1.5 text-xs font-medium text-[#5D6B78] hover:text-[#172536] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={uniqueToImport.length === 0}
                onClick={handleConfirmImport}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#176B87] hover:bg-[#115269] disabled:bg-[#9FB1BE] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
              >
                Import {uniqueToImport.length} {uniqueToImport.length === 1 ? 'row' : 'rows'}
              </button>
            </div>
          </div>

          <div className="divide-y divide-[#E8EEF2]">
            {parsedFiles.map((file) => (
              <div key={file.fileName} className="px-6 py-4 flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-[#172536]">{file.fileName}</p>
                  {file.error ? (
                    <p className="text-xs text-[#BE123C] mt-1 inline-flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      {file.error}
                    </p>
                  ) : (
                    <p className="text-xs text-[#5D6B78] mt-1 font-mono tabular-nums">
                      {file.responses.length} rows · {file.matchedColumns.length} matched columns
                      {file.ignoredColumns.length > 0
                        ? ` · ${file.ignoredColumns.length} ignored (${file.ignoredColumns.slice(0, 3).join(', ')})`
                        : ''}
                    </p>
                  )}
                </div>
                <span className="text-xs font-medium text-[#0F766E]">
                  {file.error ? 'Cannot import' : 'Ready'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

interface LiveQuestionnaireFormProps {
  onSubmitSingle: (response: StudyResponse) => Promise<boolean> | boolean | void;
  isEndUser?: boolean;
}

export function LiveQuestionnaireForm({
  onSubmitSingle,
  isEndUser = false,
}: LiveQuestionnaireFormProps) {
  const [answers, setAnswers] = useState<QuestionnaireAnswers>(() => loadFormDraft());
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  const answeredCount = QUESTIONS.filter((q) => (answers[q.key] ?? '').trim().length > 0).length;
  const bioFilledCount = BIO_FIELDS.filter((f) => (answers[f.key] ?? '').trim().length > 0).length;
  const dobCheck = computeAgeFromDob((answers.Bio_Date_Of_Birth ?? '').trim());
  const ageBandMismatch =
    Boolean(dobCheck?.expectedGroup) &&
    Boolean(answers.Q1_Age) &&
    answers.Q1_Age !== dobCheck?.expectedGroup;

  const setField = (key: keyof QuestionnaireAnswers, value: string) => {
    setAnswers((prev) => ({ ...prev, [key]: value }));
    if (feedback) setFeedback(null);
  };

  const handleSaveDraft = () => {
    const ok = saveFormDraft(answers);
    setFeedback(
      ok
        ? 'Draft saved locally in this browser.'
        : 'Could not save draft. Browser storage may be restricted.'
    );
  };

  const handleClear = () => {
    clearFormDraft();
    setAnswers({});
    setShowClearConfirm(false);
    setFeedback('Saved draft cleared from this browser.');
  };

  const handleExportSingleCsv = () => {
    const headers = ALL_CSV_HEADERS;
    const esc = (v: string | undefined) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = `\ufeff${headers.map(esc).join(',')}\r\n${headers.map((k) => esc(answers[k])).join(',')}`;
    triggerFileDownload(csv, 'ART_adherence_questionnaire_response.csv', 'text/csv;charset=utf-8');
    setFeedback('CSV response downloaded.');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (answeredCount === 0) {
      setFeedback('Please answer at least one question before submitting.');
      return;
    }
    const record = createResponseRecord(answers, 'form', 'Live Questionnaire Entry');
    const result = await onSubmitSingle(record);
    if (result === false) {
      setFeedback('Could not save response right now. Please try again.');
      return;
    }
    clearFormDraft();
    setAnswers({});
    setFeedback(
      isEndUser
        ? `Response ${record.id} submitted confidentially. Thank you for participating.`
        : `Response ${record.id} saved.`
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <form onSubmit={handleSubmit} className="bg-white border border-[#D9E1E8] rounded-xl p-6 md:p-8 max-w-4xl">
      <div className="pb-6 border-b border-[#E8EEF2] mb-6">
        <p className="text-xs font-medium text-[#176B87] mb-2">
          {isEndUser
            ? 'Confidential Questionnaire · Optional Bio Data'
            : 'Live Entry Form · Matches Attached Questionnaire'}
        </p>
        <h2 className="text-xl font-bold text-[#172536] mb-2">
          Adolescent ART Adherence Questionnaire
        </h2>
        <p className="text-sm text-[#5D6B78] leading-relaxed">
          {STUDY_META.title}. Participant bio data fields below are optional—leave them blank to submit anonymously. Only record identifying details when covered by study consent and ethics approval.
        </p>
        <p className="text-xs font-mono text-[#5D6B78] tabular-nums mt-3">
          Progress: {answeredCount} of {QUESTIONS.length} questions answered
          {bioFilledCount > 0 ? ` · ${bioFilledCount} of ${BIO_FIELDS.length} bio fields filled` : ''}
        </p>
      </div>

      {feedback && (
        <div className="mb-6 bg-[#EAF3F6] border border-[#BBD8E2] rounded-lg px-4 py-3 text-sm text-[#172536] flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-[#0F766E] shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="space-y-10">
        <section>
          <div className="pb-2.5 border-b border-[#D9E1E8] mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-base font-bold text-[#172536]">
              Participant Bio Data (Optional)
            </h3>
            <span className="text-xs text-[#5D6B78]">
              Shared in saved records, PDF, and CSV exports
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {BIO_FIELDS.map((field) => (
              <div key={field.key}>
                <label
                  htmlFor={field.key}
                  className="block text-xs font-semibold text-[#172536] mb-1.5"
                >
                  {field.label}
                </label>

                {field.type === 'select' && field.options ? (
                  <select
                    id={field.key}
                    name={field.key}
                    value={answers[field.key] ?? ''}
                    onChange={(e) => setField(field.key, e.target.value)}
                    className="w-full h-10 px-3 text-sm bg-white border border-[#C7D3DC] rounded-lg text-[#172536] focus:outline-none focus:ring-2 focus:ring-[#176B87]/25 focus:border-[#176B87]"
                  >
                    <option value="">{field.placeholder}</option>
                    {field.options.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id={field.key}
                    name={field.key}
                    type={field.type}
                    value={answers[field.key] ?? ''}
                    onChange={(e) => setField(field.key, e.target.value)}
                    placeholder={field.placeholder}
                    className="w-full h-10 px-3 text-sm bg-white border border-[#C7D3DC] rounded-lg text-[#172536] placeholder:text-[#8696A5] focus:outline-none focus:ring-2 focus:ring-[#176B87]/25 focus:border-[#176B87]"
                  />
                )}

                {field.key === 'Bio_Date_Of_Birth' && dobCheck && (
                  <p
                    className={`mt-1.5 text-xs ${
                      dobCheck.expectedGroup ? 'text-[#5D6B78]' : 'text-[#B45309]'
                    }`}
                  >
                    Calculated age: <span className="font-mono font-medium">{dobCheck.age} yrs</span>
                    {dobCheck.expectedGroup
                      ? ` (matches ${dobCheck.expectedGroup})`
                      : ' — outside the 10–19 year study target'}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>

        {SECTIONS.map((section) => {
          const qs = QUESTIONS.filter((q) => q.section === section.id);
          return (
            <section key={section.id}>
              <h3 className="text-base font-bold text-[#172536] pb-2.5 border-b border-[#D9E1E8] mb-2">
                {section.code.toUpperCase()}: {section.title}
              </h3>

              <div className="divide-y divide-[#EEF2F5]">
                {qs.map((q) => (
                  <div key={q.key} className="py-4">
                    <label
                      htmlFor={q.type === 'textarea' ? q.key : undefined}
                      className="block text-[15px] font-semibold text-[#172536] mb-2.5"
                    >
                      {q.label}
                    </label>
                    {q.conditionalHint && (
                      <p className="text-xs text-[#5D6B78] mb-2.5">{q.conditionalHint}</p>
                    )}

                    {q.type === 'radio' && q.options ? (
                      <>
                        <div className="flex flex-wrap gap-x-5 gap-y-2.5">
                          {q.options.map((opt) => (
                            <label
                              key={opt}
                              className="inline-flex items-center gap-2 text-sm text-[#172536] cursor-pointer select-none"
                            >
                              <input
                                type="radio"
                                name={q.key}
                                value={opt}
                                checked={answers[q.key] === opt}
                                onChange={() => setField(q.key, opt)}
                                className="w-4 h-4 accent-[#176B87] cursor-pointer"
                              />
                              <span>{opt}</span>
                            </label>
                          ))}
                        </div>

                        {q.key === 'Q1_Age' && dobCheck?.expectedGroup && (
                          <div className="mt-2.5 text-xs flex flex-wrap items-center gap-2">
                            {ageBandMismatch ? (
                              <>
                                <span className="text-[#B45309] inline-flex items-center gap-1">
                                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                  Date of birth indicates {dobCheck.age} yrs ({dobCheck.expectedGroup}), but {answers.Q1_Age} is selected.
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setField('Q1_Age', dobCheck.expectedGroup!)}
                                  className="font-semibold text-[#176B87] hover:underline cursor-pointer"
                                >
                                  Use {dobCheck.expectedGroup}
                                </button>
                              </>
                            ) : !answers.Q1_Age ? (
                              <button
                                type="button"
                                onClick={() => setField('Q1_Age', dobCheck.expectedGroup!)}
                                className="font-medium text-[#176B87] hover:underline cursor-pointer"
                              >
                                Match date of birth ({dobCheck.age} yrs → {dobCheck.expectedGroup})
                              </button>
                            ) : null}
                          </div>
                        )}

                        {q.otherKey && (
                          <input
                            type="text"
                            name={q.otherKey}
                            value={answers[q.otherKey] ?? ''}
                            onChange={(e) => setField(q.otherKey!, e.target.value)}
                            placeholder="If other, specify"
                            className="mt-3 w-full max-w-md px-3 py-2 text-sm bg-white border border-[#C7D3DC] rounded-lg text-[#172536] placeholder:text-[#8696A5] focus:outline-none focus:ring-2 focus:ring-[#176B87]/25 focus:border-[#176B87]"
                          />
                        )}
                      </>
                    ) : (
                      <textarea
                        id={q.key}
                        name={q.key}
                        rows={4}
                        value={answers[q.key] ?? ''}
                        onChange={(e) => setField(q.key, e.target.value)}
                        placeholder="Enter participant suggestions..."
                        className="w-full px-3 py-2.5 text-sm bg-white border border-[#C7D3DC] rounded-lg text-[#172536] placeholder:text-[#8696A5] focus:outline-none focus:ring-2 focus:ring-[#176B87]/25 focus:border-[#176B87] resize-y"
                      />
                    )}
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      <div className="mt-8 pt-6 border-t border-[#D9E1E8] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#176B87] hover:bg-[#115269] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            {isEndUser ? 'Submit Response' : 'Submit to Dashboard'}
          </button>

          <button
            type="button"
            onClick={handleSaveDraft}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-[#172536] bg-[#E8EEF2] hover:bg-[#DCE4EA] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            Save draft
          </button>

          <button
            type="button"
            onClick={handleExportSingleCsv}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-[#176B87] hover:bg-[#EAF3F6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Download CSV
          </button>
        </div>

        {showClearConfirm ? (
          <div className="inline-flex items-center gap-2">
            <span className="text-xs text-[#5D6B78]">Clear draft?</span>
            <button
              type="button"
              onClick={handleClear}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-[#BE123C] hover:bg-[#9F1239] rounded-md cursor-pointer"
            >
              Confirm
            </button>
            <button
              type="button"
              onClick={() => setShowClearConfirm(false)}
              className="px-3 py-1.5 text-xs font-medium text-[#5D6B78] hover:text-[#172536] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setShowClearConfirm(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#5D6B78] hover:text-[#BE123C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear draft
          </button>
        )}
      </div>
    </form>
  );
}

function OriginalHtmlViewer() {
  return (
    <div className="bg-white border border-[#D9E1E8] rounded-xl overflow-hidden">
      <div className="px-6 py-4 border-b border-[#E8EEF2] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[#172536]">
            Original Attached Questionnaire
          </h3>
          <p className="text-xs text-[#5D6B78] mt-0.5">
            Direct preview of <span className="font-mono">ART_Adherence_Questionnaire_979e966e.html</span> — download responses as CSV, then drop them in the Upload CSV tab.
          </p>
        </div>
        <a
          href={STUDY_META.originalFormPath}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#176B87] bg-[#EAF3F6] hover:bg-[#DCEBF0] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          Open in new tab
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
      <iframe
        title="Original ART Adherence Questionnaire"
        src={STUDY_META.originalFormPath}
        className="w-full h-[720px] bg-[#F4F7F9]"
      />
    </div>
  );
}
