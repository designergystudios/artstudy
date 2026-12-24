import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Search } from 'lucide-react';
import {
  ADHERENCE_COLORS,
  QuestionDefinition,
  QUESTIONS,
  SectionId,
  SECTIONS,
  StudyResponse,
} from '../data/questionnaireSchema';
import {
  extractSuggestionThemes,
  formatShortTimestamp,
  getDistribution,
} from '../utils/csvAndStats';

interface FactorAnalysisViewProps {
  responses: StudyResponse[];
  activeSection: SectionId;
  onChangeSection: (section: SectionId) => void;
  onSelectResponse: (response: StudyResponse) => void;
}

const ADHERENCE_LEVELS = ['Very good', 'Good', 'Fair', 'Poor'];

export function FactorAnalysisView({
  responses,
  activeSection,
  onChangeSection,
  onSelectResponse,
}: FactorAnalysisViewProps) {
  const [compareAdherence, setCompareAdherence] = useState(false);

  const sectionIndex = SECTIONS.findIndex((s) => s.id === activeSection);
  const section = SECTIONS[sectionIndex] ?? SECTIONS[0];
  const prevSection = sectionIndex > 0 ? SECTIONS[sectionIndex - 1] : null;
  const nextSection = sectionIndex < SECTIONS.length - 1 ? SECTIONS[sectionIndex + 1] : null;

  const sectionQuestions = QUESTIONS.filter(
    (q) => q.section === activeSection && q.type === 'radio'
  );

  return (
    <div className="space-y-6">
      {/* Clean Horizontal Section Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#D9E1E8] pb-4">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label="Study sections"
        >
          {SECTIONS.map((s) => {
            const active = s.id === activeSection;
            return (
              <button
                key={s.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => onChangeSection(s.id)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#176B87] text-white'
                    : 'bg-white border border-[#D9E1E8] text-[#5D6B78] hover:text-[#172536] hover:border-[#9FB1BE]'
                }`}
              >
                {s.id}. {s.shortTitle}
              </button>
            );
          })}
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-medium text-[#172536] cursor-pointer select-none whitespace-nowrap shrink-0">
          <input
            type="checkbox"
            checked={compareAdherence}
            onChange={(e) => setCompareAdherence(e.target.checked)}
            className="w-4 h-4 accent-[#176B87] rounded cursor-pointer"
          />
          Break down bars by adherence (Q29)
        </label>
      </div>

      {/* Section Title & Optional Legend */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#172536]">
            {section.code}: {section.title}
          </h2>
          <p className="text-sm text-[#5D6B78] mt-1">{section.description}</p>
        </div>

        {compareAdherence && (
          <div className="flex flex-wrap items-center gap-3 text-xs text-[#5D6B78]">
            {ADHERENCE_LEVELS.map((level) => (
              <span key={level} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: ADHERENCE_COLORS[level] }}
                />
                {level}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Easy-to-Scan Question Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {sectionQuestions.map((question) => (
          <SimpleQuestionCard
            key={question.key}
            question={question}
            responses={responses}
            compareAdherence={compareAdherence && question.key !== 'Q29_Adherence'}
          />
        ))}
      </div>

      {/* Participant Suggestions (Q30) integrated cleanly inside Section E */}
      {activeSection === 'E' && (
        <SuggestionsBlock responses={responses} onSelectResponse={onSelectResponse} />
      )}

      {/* Simple Previous / Next Section Navigation */}
      <div className="pt-4 border-t border-[#D9E1E8] flex items-center justify-between gap-4">
        {prevSection ? (
          <button
            type="button"
            onClick={() => {
              onChangeSection(prevSection.id);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#172536] bg-white border border-[#D9E1E8] hover:border-[#176B87] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Previous: {prevSection.id}. {prevSection.shortTitle}
          </button>
        ) : (
          <span />
        )}

        {nextSection ? (
          <button
            type="button"
            onClick={() => {
              onChangeSection(nextSection.id);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#176B87] hover:bg-[#115269] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Next: {nextSection.id}. {nextSection.shortTitle}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        ) : (
          <span />
        )}
      </div>
    </div>
  );
}

interface SimpleQuestionCardProps {
  question: QuestionDefinition;
  responses: StudyResponse[];
  compareAdherence: boolean;
}

function SimpleQuestionCard({
  question,
  responses,
  compareAdherence,
}: SimpleQuestionCardProps) {
  const dist = getDistribution(responses, question.key, question.options);
  const topRow = [...dist.rows].sort((a, b) => b.count - a.count)[0];
  const otherEntries = question.otherKey
    ? responses
        .map((r) => (r.answers[question.otherKey!] ?? '').trim())
        .filter((val) => val.length > 0)
    : [];

  return (
    <article className="bg-white border border-[#D9E1E8] rounded-xl p-5 flex flex-col">
      <div className="mb-4">
        <h3 className="text-[15px] font-semibold text-[#172536] leading-snug">
          {question.label}
        </h3>
        <p className="text-xs text-[#5D6B78] mt-1">
          {topRow && topRow.count > 0 ? (
            <>
              Most common: <span className="font-medium text-[#172536]">{topRow.label}</span> ({topRow.pct}%)
            </>
          ) : (
            'No answers yet'
          )}
          <span className="mx-1.5" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{dist.answered} answered</span>
        </p>
      </div>

      <div className="space-y-3 flex-1">
        {dist.rows.map((row) => {
          const matching = responses.filter((r) => r.answers[question.key] === row.label);
          const segments = compareAdherence
            ? ADHERENCE_LEVELS.map((level) => ({
                level,
                count: matching.filter((r) => r.answers.Q29_Adherence === level).length,
              })).filter((s) => s.count > 0)
            : [];
          const segTotal = segments.reduce((sum, s) => sum + s.count, 0);

          const isTop = topRow && row.label === topRow.label && row.count > 0;

          return (
            <div key={row.label}>
              <div className="flex items-baseline justify-between gap-3 text-sm mb-1">
                <span className={isTop ? 'font-medium text-[#172536]' : 'text-[#3F5161]'}>
                  {row.label}
                </span>
                <span className="font-mono text-xs text-[#5D6B78] tabular-nums shrink-0">
                  {row.count} ({row.pct}%)
                </span>
              </div>

              {compareAdherence && segTotal > 0 ? (
                <div className="h-2.5 bg-[#EEF3F6] rounded-full overflow-hidden flex">
                  {segments.map((seg) => (
                    <div
                      key={seg.level}
                      title={`${row.label} → ${seg.level}: ${seg.count}`}
                      className="h-full transition-all duration-300"
                      style={{
                        width: `${(seg.count / Math.max(1, dist.answered)) * 100}%`,
                        backgroundColor: ADHERENCE_COLORS[seg.level] ?? '#64748B',
                      }}
                    />
                  ))}
                </div>
              ) : (
                <div className="h-2.5 bg-[#EEF3F6] rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${dist.answered > 0 ? (row.count / dist.answered) * 100 : 0}%`,
                      backgroundColor:
                        question.key === 'Q29_Adherence'
                          ? ADHERENCE_COLORS[row.label] ?? '#176B87'
                          : isTop
                          ? '#176B87'
                          : '#86B3C2',
                    }}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {otherEntries.length > 0 && (
        <div className="mt-4 pt-3 border-t border-[#EEF2F5]">
          <p className="text-[11px] font-semibold text-[#5D6B78] uppercase tracking-wide mb-1.5">
            Other (specify) · {otherEntries.length}
          </p>
          <ul className="space-y-1 text-xs text-[#172536]">
            {otherEntries.slice(0, 8).map((entry, idx) => (
              <li key={`${question.key}-other-${idx}`} className="truncate">
                {entry}
              </li>
            ))}
            {otherEntries.length > 8 && (
              <li className="text-[#5D6B78]">
                +{otherEntries.length - 8} more in Records
              </li>
            )}
          </ul>
        </div>
      )}
    </article>
  );
}

interface SuggestionsBlockProps {
  responses: StudyResponse[];
  onSelectResponse: (response: StudyResponse) => void;
}

function SuggestionsBlock({ responses, onSelectResponse }: SuggestionsBlockProps) {
  const [search, setSearch] = useState('');
  const [selectedTheme, setSelectedTheme] = useState('all');

  const withText = useMemo(
    () => responses.filter((r) => (r.answers.Q30_Suggestions ?? '').trim().length > 0),
    [responses]
  );
  const themes = useMemo(() => extractSuggestionThemes(responses), [responses]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const ids =
      selectedTheme === 'all'
        ? null
        : new Set(themes.find((t) => t.theme === selectedTheme)?.matches.map((m) => m.id) ?? []);
    return withText.filter((r) => {
      if (ids && !ids.has(r.id)) return false;
      if (q && !(r.answers.Q30_Suggestions ?? '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [withText, search, selectedTheme, themes]);

  return (
    <section className="bg-white border border-[#D9E1E8] rounded-xl overflow-hidden">
      <div className="px-6 py-4 border-b border-[#E8EEF2] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-[#172536]">
            30. Suggestions from Participants
          </h3>
          <p className="text-xs text-[#5D6B78] mt-0.5 font-mono tabular-nums">
            {filtered.length} of {withText.length} written suggestions
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {themes.length > 0 && (
            <select
              aria-label="Filter suggestions by topic"
              value={selectedTheme}
              onChange={(e) => setSelectedTheme(e.target.value)}
              className="h-9 px-3 text-xs font-medium bg-[#F9FBFC] border border-[#D9E1E8] rounded-lg text-[#172536] focus:outline-none focus:border-[#176B87]"
            >
              <option value="all">All topics</option>
              {themes.map((t) => (
                <option key={t.theme} value={t.theme}>
                  {t.theme} ({t.count})
                </option>
              ))}
            </select>
          )}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#5D6B78] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes..."
              className="h-9 pl-8 pr-3 text-xs bg-[#F9FBFC] border border-[#D9E1E8] rounded-lg text-[#172536] placeholder:text-[#8696A5] focus:outline-none focus:border-[#176B87]"
            />
          </div>
        </div>
      </div>

      <div className="divide-y divide-[#E8EEF2]">
        {filtered.length === 0 ? (
          <p className="px-6 py-8 text-sm text-[#5D6B78] text-center">
            No written suggestions match this filter yet.
          </p>
        ) : (
          filtered.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onSelectResponse(r)}
              className="w-full text-left px-6 py-4 hover:bg-[#F9FBFC] transition-colors cursor-pointer"
            >
              <p className="text-sm text-[#172536] leading-relaxed mb-1.5">
                “{r.answers.Q30_Suggestions}”
              </p>
              <p className="text-xs text-[#5D6B78]">
                <span className="font-mono text-[#176B87]">{r.id}</span>
                <span className="mx-1.5">·</span>
                {r.answers.Q1_Age || 'Age unlisted'}
                <span className="mx-1.5">·</span>
                {r.answers.Q29_Adherence || 'Adherence unlisted'}
                <span className="mx-1.5">·</span>
                <span className="font-mono tabular-nums">{formatShortTimestamp(r.submittedAt)}</span>
              </p>
            </button>
          ))
        )}
      </div>
    </section>
  );
}
