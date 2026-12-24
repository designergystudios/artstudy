import { useMemo, useState } from 'react';
import { Search, Download, ArrowUpDown, FileJson, FileText, FileSpreadsheet } from 'lucide-react';
import {
  ADHERENCE_COLORS,
  StudyResponse,
} from '../data/questionnaireSchema';
import { triggerFileDownload } from '../utils/csvAndStats';
import {
  exportNumberedBatchCSV,
  exportSingleSurveyCSV,
  exportSingleSurveyPDF,
  formatSurveyDateTime,
  getFirstSurvey,
} from '../utils/surveyExport';

interface ResponsesTableViewProps {
  responses: StudyResponse[];
  allResponses: StudyResponse[];
  numberMap: Map<string, number>;
  onSelectResponse: (response: StudyResponse) => void;
}

type SortKey = 'number' | 'submittedAt' | 'Q1_Age' | 'Q29_Adherence' | 'Q26_Missed_7_days';

export function ResponsesTableView({
  responses,
  allResponses,
  numberMap,
  onSelectResponse,
}: ResponsesTableViewProps) {
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('number');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const firstSurvey = useMemo(
    () => getFirstSurvey(allResponses, numberMap),
    [allResponses, numberMap]
  );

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
          const num = numberMap.get(r.id);
          if (num && (`#${num}`.includes(q) || `survey #${num}`.includes(q))) return true;
          if (r.id.toLowerCase().includes(q)) return true;
          if ((r.sourceLabel ?? '').toLowerCase().includes(q)) return true;
          return Object.values(r.answers).some((val) =>
            String(val ?? '').toLowerCase().includes(q)
          );
        })
      : responses;

    return [...filtered].sort((a, b) => {
      if (sortKey === 'number') {
        const diff = (numberMap.get(a.id) ?? 0) - (numberMap.get(b.id) ?? 0);
        return sortDir === 'asc' ? diff : -diff;
      }
      const aVal = sortKey === 'submittedAt' ? a.submittedAt : a.answers[sortKey] ?? '';
      const bVal = sortKey === 'submittedAt' ? b.submittedAt : b.answers[sortKey] ?? '';
      const cmp = aVal.localeCompare(bVal);
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [responses, numberMap, search, sortKey, sortDir]);

  const handleExportCsv = () => {
    exportNumberedBatchCSV(rows, numberMap);
  };

  const handleExportJson = () => {
    const payload = rows.map((r) => ({
      surveyNumber: numberMap.get(r.id) ?? null,
      ...r,
    }));
    triggerFileDownload(
      JSON.stringify(payload, null, 2),
      `ART_adherence_surveys_${new Date().toISOString().slice(0, 10)}.json`,
      'application/json'
    );
  };

  return (
    <div className="space-y-4">
      {/* Quick Download Bar for Survey #1 */}
      {firstSurvey && (
        <div className="bg-white border border-[#D9E1E8] rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[#5D6B78]">
            <span className="font-semibold text-[#172536]">
              Survey #{firstSurvey.number}
            </span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span className="font-mono text-[#176B87]">{firstSurvey.response.id}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {formatSurveyDateTime(firstSurvey.response.submittedAt)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => exportSingleSurveyPDF(firstSurvey.response, firstSurvey.number)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#176B87] hover:bg-[#115269] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              Download Survey #{firstSurvey.number} (PDF)
            </button>
            <button
              type="button"
              onClick={() => exportSingleSurveyCSV(firstSurvey.response, firstSurvey.number)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#172536] bg-[#E8EEF2] hover:bg-[#DCE4EA] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Download Survey #{firstSurvey.number} (CSV)
            </button>
          </div>
        </div>
      )}

      <div className="bg-white border border-[#D9E1E8] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E8EEF2] flex flex-wrap items-center justify-between gap-4">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-[#5D6B78] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search survey #, ID, barrier, or Q30 text..."
              className="w-full h-9 pl-9 pr-3 text-xs bg-[#F9FBFC] border border-[#D9E1E8] rounded-lg text-[#172536] placeholder:text-[#8696A5] focus:outline-none focus:ring-2 focus:ring-[#176B87]/25 focus:border-[#176B87]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-mono text-[#5D6B78] tabular-nums mr-1">
              {rows.length} {rows.length === 1 ? 'survey' : 'surveys'}
            </span>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={rows.length === 0}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-[#172536] bg-[#E8EEF2] hover:bg-[#DCE4EA] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              All CSV
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              disabled={rows.length === 0}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-[#172536] bg-[#E8EEF2] hover:bg-[#DCE4EA] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileJson className="w-3.5 h-3.5" />
              All JSON
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E8EEF2] bg-[#F9FBFC] text-left text-xs font-medium text-[#5D6B78]">
                <th className="py-2.5 px-6 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('number')}
                    className="inline-flex items-center gap-1 hover:text-[#172536] cursor-pointer"
                  >
                    Survey #
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('submittedAt')}
                    className="inline-flex items-center gap-1 hover:text-[#172536] cursor-pointer"
                  >
                    Time Surveyed
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 whitespace-nowrap">Participant</th>
                <th className="py-2.5 px-4 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('Q1_Age')}
                    className="inline-flex items-center gap-1 hover:text-[#172536] cursor-pointer"
                  >
                    Age / Sex
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 whitespace-nowrap">Residence</th>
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
                <th className="py-2.5 px-6 whitespace-nowrap text-right">Download</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EEF2]">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-sm text-[#5D6B78]">
                    No surveys match your current search or filters.
                  </td>
                </tr>
              ) : (
                rows.map((r) => {
                  const num = numberMap.get(r.id) ?? 0;
                  return (
                    <tr
                      key={r.id}
                      onClick={() => onSelectResponse(r)}
                      className="hover:bg-[#F4F7F9] cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-6 font-mono text-xs font-semibold text-[#172536] whitespace-nowrap tabular-nums">
                        #{num}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-xs text-[#5D6B78] whitespace-nowrap tabular-nums">
                        {formatSurveyDateTime(r.submittedAt)}
                      </td>
                      <td className="py-2.5 px-4 text-xs whitespace-nowrap max-w-[180px] truncate">
                        <span className="font-medium text-[#172536]">
                          {r.answers.Bio_Full_Name ||
                            r.answers.Bio_Participant_Code ||
                            'Anonymous'}
                        </span>
                        <span className="block font-mono text-[10px] text-[#8696A5]">
                          {r.id}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-[#172536] whitespace-nowrap">
                        {r.answers.Q1_Age || '—'} · {r.answers.Q2_Sex || '—'}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-[#5D6B78] whitespace-nowrap">
                        {r.answers.Q5_Residence || '—'}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-xs text-[#172536] whitespace-nowrap">
                        {r.answers.Q26_Missed_7_days || '—'}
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
                      <td
                        className="py-2 px-6 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            title={`Download Survey #${num} as PDF`}
                            onClick={() => exportSingleSurveyPDF(r, num)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#176B87] bg-[#EAF3F6] hover:bg-[#DCEBF0] rounded-md transition-colors cursor-pointer"
                          >
                            <FileText className="w-3 h-3" />
                            PDF
                          </button>
                          <button
                            type="button"
                            title={`Download Survey #${num} as CSV`}
                            onClick={() => exportSingleSurveyCSV(r, num)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#172536] bg-[#E8EEF2] hover:bg-[#DCE4EA] rounded-md transition-colors cursor-pointer"
                          >
                            <FileSpreadsheet className="w-3 h-3" />
                            CSV
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
