import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from 'recharts';
import { ArrowRight } from 'lucide-react';
import {
  ADHERENCE_COLORS,
  SectionId,
  SECTIONS,
  StudyResponse,
} from '../data/questionnaireSchema';
import { getDistribution, pctOf } from '../utils/csvAndStats';

interface OverviewViewProps {
  responses: StudyResponse[];
  allCount: number;
  onOpenSection: (sectionId: SectionId) => void;
  onOpenRecords: () => void;
}

const ADHERENCE_ORDER = ['Very good', 'Good', 'Fair', 'Poor'];

function topAnswerText(responses: StudyResponse[], key: Parameters<typeof getDistribution>[1]): string {
  const dist = getDistribution(responses, key);
  const top = [...dist.rows].sort((a, b) => b.count - a.count)[0];
  if (!top || top.count === 0) return 'No answers yet';
  return `${top.label} (${top.pct}%)`;
}

export function OverviewView({
  responses,
  allCount,
  onOpenSection,
  onOpenRecords,
}: OverviewViewProps) {
  const n = responses.length;

  const adherenceAnswered = responses.filter((r) => Boolean(r.answers.Q29_Adherence));
  const goodOrVeryGood = adherenceAnswered.filter(
    (r) => r.answers.Q29_Adherence === 'Very good' || r.answers.Q29_Adherence === 'Good'
  ).length;

  const missed7Answered = responses.filter((r) => Boolean(r.answers.Q26_Missed_7_days));
  const missed7Any = missed7Answered.filter((r) => r.answers.Q26_Missed_7_days !== 'None').length;

  const fearAnswered = responses.filter((r) => Boolean(r.answers.Q15_Fear_disclosure));
  const fearYes = fearAnswered.filter((r) => r.answers.Q15_Fear_disclosure === 'Yes').length;

  const adherenceDist = getDistribution(responses, 'Q29_Adherence', ADHERENCE_ORDER);
  const barrierDist = getDistribution(responses, 'Q28_Main_reason')
    .rows.filter((r) => r.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const demographicSnapshot = [
    {
      label: 'Age group (Q1)',
      dist: getDistribution(responses, 'Q1_Age', ['10–12 years', '13–15 years', '16–17 years', '18–19 years']),
    },
    {
      label: 'Sex (Q2)',
      dist: getDistribution(responses, 'Q2_Sex', ['Male', 'Female', 'Prefer not to say']),
    },
    {
      label: 'Schooling status (Q3)',
      dist: getDistribution(responses, 'Q3_Schooling', [
        'Primary school',
        'Secondary school',
        'College/vocational training',
        'Not currently in school',
      ]),
    },
    {
      label: 'Residence (Q5)',
      dist: getDistribution(responses, 'Q5_Residence', ['Urban', 'Rural']),
    },
  ];

  const kpis = [
    {
      label: 'Total responses',
      value: String(n),
      sub: n === allCount ? 'Click Records to browse' : `Filtered from ${allCount}`,
      color: 'text-[#172536]',
      onClick: onOpenRecords,
    },
    {
      label: 'Good or very good adherence',
      value: pctOf(goodOrVeryGood, adherenceAnswered.length),
      sub: `${goodOrVeryGood} of ${adherenceAnswered.length} participants`,
      color: 'text-[#0F766E]',
      onClick: () => onOpenSection('E'),
    },
    {
      label: 'Missed a dose (past 7 days)',
      value: pctOf(missed7Any, missed7Answered.length),
      sub: `${missed7Any} of ${missed7Answered.length} participants`,
      color: 'text-[#BE123C]',
      onClick: () => onOpenSection('E'),
    },
    {
      label: 'Fear of status disclosure',
      value: pctOf(fearYes, fearAnswered.length),
      sub: `${fearYes} of ${fearAnswered.length} participants`,
      color: 'text-[#B45309]',
      onClick: () => onOpenSection('C'),
    },
  ];

  const sectionHighlights: Record<SectionId, { label: string; stat: string }> = {
    A: {
      label: 'Largest age group',
      stat: topAnswerText(responses, 'Q1_Age'),
    },
    B: {
      label: 'Top forgetfulness reason',
      stat: topAnswerText(responses, 'Q8_Forget_reason'),
    },
    C: {
      label: 'Primary support person',
      stat: topAnswerText(responses, 'Q14_Main_support'),
    },
    D: {
      label: 'Most common travel time',
      stat: topAnswerText(responses, 'Q19_Travel_time'),
    },
    E: {
      label: 'Top missed-dose barrier',
      stat: topAnswerText(responses, 'Q28_Main_reason'),
    },
  };

  return (
    <div className="space-y-8">
      {/* 4 Big Calm Headline Numbers */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={kpi.onClick}
            className="bg-white border border-[#D9E1E8] hover:border-[#176B87]/50 rounded-xl p-5 text-left transition-colors cursor-pointer group"
          >
            <p className="text-xs font-medium text-[#5D6B78] mb-2">{kpi.label}</p>
            <p className={`text-3xl font-mono font-semibold tabular-nums tracking-tight ${kpi.color}`}>
              {kpi.value}
            </p>
            <p className="text-xs text-[#5D6B78] mt-1.5 font-mono tabular-nums group-hover:text-[#176B87] transition-colors">
              {kpi.sub}
            </p>
          </button>
        ))}
      </section>

      {/* Just 2 Clean Side-by-Side Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <section className="bg-white border border-[#D9E1E8] rounded-xl p-6 flex flex-col">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-semibold text-[#172536]">
                Overall ART Adherence
              </h2>
              <p className="text-xs text-[#5D6B78] mt-0.5">
                How participants rated their overall adherence (Q29)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenSection('E')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#176B87] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Details
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={adherenceDist.rows} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E8EEF2" />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#5D6B78', fontSize: 12 }}
                  axisLine={{ stroke: '#D9E1E8' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#5D6B78', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#F4F7F9' }}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #D9E1E8',
                    fontSize: '12px',
                  }}
                  formatter={(value: unknown, _name: unknown, props: { payload?: { pct?: number } }) => [
                    `${value} (${props.payload?.pct ?? 0}%)`,
                    'Participants',
                  ]}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={60}>
                  {adherenceDist.rows.map((entry) => (
                    <Cell
                      key={entry.label}
                      fill={ADHERENCE_COLORS[entry.label] ?? '#176B87'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white border border-[#D9E1E8] rounded-xl p-6 flex flex-col">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-semibold text-[#172536]">
                Top Reasons for Missing ART
              </h2>
              <p className="text-xs text-[#5D6B78] mt-0.5">
                Main reported barriers (Q28)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenSection('B')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#176B87] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Explore factors
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {barrierDist.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-sm text-[#5D6B78]">
              No barrier responses recorded yet.
            </div>
          ) : (
            <div className="space-y-4 flex-1 flex flex-col justify-center">
              {barrierDist.map((item, idx) => {
                const width = Math.max(5, (item.count / Math.max(1, barrierDist[0].count)) * 100);
                return (
                  <div key={item.label}>
                    <div className="flex items-baseline justify-between gap-3 text-sm mb-1.5">
                      <span className="font-medium text-[#172536] truncate">{item.label}</span>
                      <span className="font-mono text-xs text-[#5D6B78] tabular-nums shrink-0">
                        {item.count} · {item.pct}%
                      </span>
                    </div>
                    <div className="h-2.5 bg-[#EEF3F6] rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${width}%`,
                          backgroundColor: idx === 0 ? '#176B87' : '#538FA4',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Compact Demographic Snapshot (Section A) */}
      <section className="bg-white border border-[#D9E1E8] rounded-xl p-6">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2 className="text-base font-semibold text-[#172536]">
              Demographic Snapshot
            </h2>
            <p className="text-xs text-[#5D6B78] mt-0.5">
              Section A breakdown across age, sex, schooling status, and residence
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenSection('A')}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#176B87] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open Section A
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {demographicSnapshot.map(({ label, dist }) => (
            <div key={label} className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-2 pb-1.5 border-b border-[#EEF2F5]">
                <h3 className="text-xs font-semibold text-[#172536]">{label}</h3>
                <span className="text-[11px] font-mono text-[#5D6B78] tabular-nums">
                  n={dist.answered}
                </span>
              </div>
              <div className="space-y-1.5">
                {dist.rows.map((row) => (
                  <div key={row.label} className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="text-[#3F5161] truncate">{row.label}</span>
                    <span className="font-mono text-[#172536] tabular-nums shrink-0">
                      {row.count} ({row.pct}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Simple Clickable Guide to Every Study Section */}
      <section>
        <div className="mb-4">
          <h2 className="text-base font-semibold text-[#172536]">
            Explore Study Sections
          </h2>
          <p className="text-xs text-[#5D6B78] mt-0.5">
            Select any section to open its full question-by-question breakdown.
          </p>
        </div>

        <div className="bg-white border border-[#D9E1E8] rounded-xl divide-y divide-[#E8EEF2]">
          {SECTIONS.map((section) => {
            const highlight = sectionHighlights[section.id];
            return (
              <button
                key={section.id}
                type="button"
                onClick={() => onOpenSection(section.id)}
                className="w-full px-6 py-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 text-left hover:bg-[#F9FBFC] transition-colors cursor-pointer group"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#172536] group-hover:text-[#176B87] transition-colors">
                    {section.code}: {section.title}
                  </p>
                  <p className="text-xs text-[#5D6B78] mt-0.5 truncate">
                    {section.description}
                  </p>
                </div>

                <div className="flex items-center gap-6 shrink-0">
                  <div className="text-left sm:text-right">
                    <p className="text-[11px] text-[#5D6B78]">{highlight.label}</p>
                    <p className="text-xs font-mono font-medium text-[#172536] tabular-nums mt-0.5">
                      {highlight.stat}
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#9FB1BE] group-hover:text-[#176B87] group-hover:translate-x-0.5 transition-all shrink-0" />
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
