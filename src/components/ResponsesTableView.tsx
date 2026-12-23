import { useMemo, useState } from 'react';
import { Search, Download, ArrowUpDown, FileJson } from 'lucide-react';
import {
  ADHERENCE_COLORS,
  StudyResponse,
} from '../data/questionnaireSchema';
import {
  exportResponsesToCSV,
  formatShortTimestamp,
  triggerFileDownload,
} from '../utils/csvAndStats';

interface ResponsesTableViewProps {
  responses: StudyResponse[];
  onSelectResponse: (response: StudyResponse) => void;
}

type SortKey = 'submittedAt' | 'Q1_Age' | 'Q29_Adherence' | 'Q26_Missed_7_days';

export function ResponsesTableView({
  responses,
  onSelectResponse,
}: ResponsesTableViewProps) {
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('submittedAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'submittedAt' ? 'desc' : 'asc');
    }
  };

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = q
      ? responses.filter((r) => {
          if (r.id.toLowerCase().includes(q)) return true;
          if ((r.sourceLabel ?? '').toLowerCase().includes(q)) return true;
          return Object.values(r.answers).some((val) =>
            String(val ?? '').toLowerCase().includes(q)
          );
        })
      : responses;

    return [...filtered].sort((a, b) => {
      const aVal = sortKey === 'submittedAt' ? a.submittedAt : a.answers[sortKey] ?? '';
      const bVal = sortKey === 'submittedAt' ? b.submittedAt : b.answers[sortKey] ?? '';
      const cmp = aVal.localeCompare(bVal);
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [responses, search, sortKey, sortDir]);

  const handleExportCsv = () => {
    triggerFileDownload(
      exportResponsesToCSV(rows),
      `ART_adherence_export_${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8'
    );
  };

  const handleExportJson = () => {
    triggerFileDownload(
      JSON.stringify(rows, null, 2),
      `ART_adherence_export_${new Date().toISOString().slice(0, 10)}.json`,
      'application/json'
    );
  };

  return (
    <div className="bg-white border border-[#D9E1E8] rounded-xl overflow-hidden">
      <div className="px-6 py-4 border-b border-[#E8EEF2] flex flex-wrap items-center justify-between gap-4">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-[#5D6B78] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID, barrier, school, or Q30 text..."
            className="w-full h-9 pl-9 pr-3 text-xs bg-[#F9FBFC] border border-[#D9E1E8] rounded-lg text-[#172536] placeholder:text-[#8696A5] focus:outline-none focus:ring-2 focus:ring-[#176B87]/25 focus:border-[#176B87]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-mono text-[#5D6B78] tabular-nums mr-1">
            {rows.length} rows
          </span>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={rows.length === 0}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-[#172536] bg-[#E8EEF2] hover:bg-[#DCE4EA] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            disabled={rows.length === 0}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-[#172536] bg-[#E8EEF2] hover:bg-[#DCE4EA] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileJson className="w-3.5 h-3.5" />
            Export JSON
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[#E8EEF2] bg-[#F9FBFC] text-left text-xs font-medium text-[#5D6B78]">
              <th className="py-2.5 px-6 whitespace-nowrap">ID</th>
              <th className="py-2.5 px-4 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => toggleSort('submittedAt')}
                  className="inline-flex items-center gap-1 hover:text-[#172536] cursor-pointer"
                >
                  Submitted
                  <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="py-2.5 px-4 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => toggleSort('Q1_Age')}
                  className="inline-flex items-center gap-1 hover:text-[#172536] cursor-pointer"
                >
                  Age
                  <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="py-2.5 px-4 whitespace-nowrap">Sex</th>
              <th className="py-2.5 px-4 whitespace-nowrap">Residence</th>
              <th className="py-2.5 px-4 whitespace-nowrap">Fear Disclosure</th>
              <th className="py-2.5 px-4 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => toggleSort('Q26_Missed_7_days')}
                  className="inline-flex items-center gap-1 hover:text-[#172536] cursor-pointer"
                >
                  Missed (7d)
                  <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="py-2.5 px-4 whitespace-nowrap">Main Reason</th>
              <th className="py-2.5 px-4 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => toggleSort('Q29_Adherence')}
                  className="inline-flex items-center gap-1 hover:text-[#172536] cursor-pointer"
                >
                  Adherence
                  <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="py-2.5 px-6 whitespace-nowrap text-right">Source</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8EEF2]">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-12 text-center text-sm text-[#5D6B78]">
                  No records match your current search or filters.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr
                  key={r.id}
                  onClick={() => onSelectResponse(r)}
                  className="hover:bg-[#F4F7F9] cursor-pointer transition-colors"
                >
                  <td className="py-2.5 px-6 font-mono text-xs font-medium text-[#176B87] whitespace-nowrap">
                    {r.id}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-xs text-[#5D6B78] whitespace-nowrap tabular-nums">
                    {formatShortTimestamp(r.submittedAt)}
                  </td>
                  <td className="py-2.5 px-4 text-xs text-[#172536] whitespace-nowrap">
                    {r.answers.Q1_Age || '—'}
                  </td>
                  <td className="py-2.5 px-4 text-xs text-[#5D6B78] whitespace-nowrap">
                    {r.answers.Q2_Sex || '—'}
                  </td>
                  <td className="py-2.5 px-4 text-xs text-[#5D6B78] whitespace-nowrap">
                    {r.answers.Q5_Residence || '—'}
                  </td>
                  <td className="py-2.5 px-4 text-xs text-[#172536] whitespace-nowrap">
                    {r.answers.Q15_Fear_disclosure || '—'}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-xs text-[#172536] whitespace-nowrap">
                    {r.answers.Q26_Missed_7_days || '—'}
                  </td>
                  <td className="py-2.5 px-4 text-xs text-[#5D6B78] whitespace-nowrap max-w-[160px] truncate">
                    {r.answers.Q28_Main_reason || '—'}
                  </td>
                  <td className="py-2.5 px-4 text-xs font-semibold whitespace-nowrap">
                    <span
                      style={{
                        color: ADHERENCE_COLORS[r.answers.Q29_Adherence || 'Not reported'] ?? '#5D6B78',
                      }}
                    >
                      {r.answers.Q29_Adherence || 'Not reported'}
                    </span>
                  </td>
                  <td className="py-2.5 px-6 text-right text-xs text-[#5D6B78] whitespace-nowrap">
                    {r.source === 'csv'
                      ? 'CSV'
                      : r.source === 'sample'
                      ? 'Sample'
                      : 'Form'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
