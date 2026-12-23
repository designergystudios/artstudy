import { RotateCcw } from 'lucide-react';
import { FilterState } from '../data/questionnaireSchema';

interface FilterBarProps {
  filters: FilterState;
  onChange: (next: FilterState) => void;
  filteredCount: number;
  totalCount: number;
}

const AGE_OPTIONS = ['10–12 years', '13–15 years', '16–17 years', '18–19 years'];
const SEX_OPTIONS = ['Male', 'Female', 'Prefer not to say'];
const RESIDENCE_OPTIONS = ['Urban', 'Rural'];
const ADHERENCE_OPTIONS = ['Very good', 'Good', 'Fair', 'Poor'];

export function FilterBar({ filters, onChange, filteredCount, totalCount }: FilterBarProps) {
  const hasActiveFilter =
    filters.age !== 'all' ||
    filters.sex !== 'all' ||
    filters.residence !== 'all' ||
    filters.adherence !== 'all';

  const resetAll = () =>
    onChange({ age: 'all', sex: 'all', residence: 'all', adherence: 'all' });

  return (
    <div className="bg-white border border-[#D9E1E8] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="text-xs font-medium text-[#5D6B78] whitespace-nowrap shrink-0 mr-1">
          Filter cohort
        </span>

        <select
          aria-label="Filter by age group"
          value={filters.age}
          onChange={(e) => onChange({ ...filters, age: e.target.value })}
          className="h-9 px-3 text-xs font-medium bg-white border border-[#D9E1E8] rounded-lg text-[#172536] focus:outline-none focus:ring-2 focus:ring-[#176B87]/25 focus:border-[#176B87] transition-colors"
        >
          <option value="all">All ages</option>
          {AGE_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by sex"
          value={filters.sex}
          onChange={(e) => onChange({ ...filters, sex: e.target.value })}
          className="h-9 px-3 text-xs font-medium bg-white border border-[#D9E1E8] rounded-lg text-[#172536] focus:outline-none focus:ring-2 focus:ring-[#176B87]/25 focus:border-[#176B87] transition-colors"
        >
          <option value="all">All sexes</option>
          {SEX_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by residence"
          value={filters.residence}
          onChange={(e) => onChange({ ...filters, residence: e.target.value })}
          className="h-9 px-3 text-xs font-medium bg-white border border-[#D9E1E8] rounded-lg text-[#172536] focus:outline-none focus:ring-2 focus:ring-[#176B87]/25 focus:border-[#176B87] transition-colors"
        >
          <option value="all">All residences</option>
          {RESIDENCE_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by self-reported adherence"
          value={filters.adherence}
          onChange={(e) => onChange({ ...filters, adherence: e.target.value })}
          className="h-9 px-3 text-xs font-medium bg-white border border-[#D9E1E8] rounded-lg text-[#172536] focus:outline-none focus:ring-2 focus:ring-[#176B87]/25 focus:border-[#176B87] transition-colors"
        >
          <option value="all">All adherence levels</option>
          {ADHERENCE_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>

        {hasActiveFilter && (
          <button
            type="button"
            onClick={resetAll}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-[#176B87] hover:text-[#115269] hover:bg-[#EAF3F6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        )}
      </div>

      <p className="text-xs text-[#5D6B78] font-mono tabular-nums whitespace-nowrap shrink-0">
        Showing {filteredCount} of {totalCount} {totalCount === 1 ? 'response' : 'responses'}
      </p>
    </div>
  );
}
