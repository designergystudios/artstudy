import {
  ALL_CSV_HEADERS,
  FilterState,
  QuestionDefinition,
  QuestionKey,
  QuestionnaireAnswers,
  QUESTIONS,
  StudyResponse,
} from '../data/questionnaireSchema';

const KNOWN_KEY_SET = new Set<string>(ALL_CSV_HEADERS);

/** Normalizes ASCII dashes to en-dashes so manually edited CSV rows still align with form values. */
export function normalizeOptionValue(question: QuestionDefinition, rawValue: string): string {
  const trimmed = rawValue.trim();
  if (!trimmed || !question.options) return trimmed;

  const exact = question.options.find((opt) => opt.toLowerCase() === trimmed.toLowerCase());
  if (exact) return exact;

  const dashNormalized = trimmed.replace(/\s*[-–—]\s*/g, '–').toLowerCase();
  const matched = question.options.find(
    (opt) => opt.replace(/\s*[-–—]\s*/g, '–').toLowerCase() === dashNormalized
  );
  return matched || trimmed;
}

/** Computes a stable content fingerprint for duplicate detection during CSV imports. */
export function computeResponseFingerprint(answers: QuestionnaireAnswers): string {
  const normalized = ALL_CSV_HEADERS.map((key) => `${key}=${(answers[key] ?? '').trim().toLowerCase()}`).join('|');
  let hash = 5381;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = ((hash << 5) + hash) ^ normalized.charCodeAt(i);
  }
  return `fp_${(hash >>> 0).toString(36)}_${normalized.length}`;
}

export function createResponseRecord(
  answers: QuestionnaireAnswers,
  source: StudyResponse['source'],
  sourceLabel?: string,
  submittedAt?: string
): StudyResponse {
  const cleaned: QuestionnaireAnswers = {};
  for (const key of ALL_CSV_HEADERS) {
    const val = (answers[key] ?? '').trim();
    if (val) cleaned[key] = val;
  }
  return {
    id: `UG-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    submittedAt: submittedAt || new Date().toISOString(),
    source,
    sourceLabel,
    answers: cleaned,
    fingerprint: computeResponseFingerprint(cleaned),
  };
}

/** RFC-4180 CSV parser supporting UTF-8 BOM, quoted commas, escaped quotes, and multiline text fields. */
export function parseCSVMatrix(input: string): string[][] {
  const clean = input.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const char = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (char === '"') {
        if (next === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\r') {
      if (next === '\n') i += 1;
      row.push(field);
      field = '';
      if (row.some((c) => c.trim().length > 0)) rows.push(row);
      row = [];
    } else if (char === '\n') {
      row.push(field);
      field = '';
      if (row.some((c) => c.trim().length > 0)) rows.push(row);
      row = [];
    } else {
      field += char;
    }
  }

  row.push(field);
  if (row.some((c) => c.trim().length > 0)) rows.push(row);
  return rows;
}

export interface ParsedCSVResult {
  fileName: string;
  responses: StudyResponse[];
  matchedColumns: string[];
  ignoredColumns: string[];
  error?: string;
}

export function parseQuestionnaireCSV(content: string, fileName: string): ParsedCSVResult {
  const matrix = parseCSVMatrix(content);
  if (matrix.length < 2) {
    return {
      fileName,
      responses: [],
      matchedColumns: [],
      ignoredColumns: [],
      error: 'File needs a header row and at least one response row.',
    };
  }

  const rawHeaders = matrix[0].map((h) => h.trim());
  const matchedColumns: string[] = [];
  const ignoredColumns: string[] = [];

  const headerMapping = rawHeaders.map((header) => {
    if (KNOWN_KEY_SET.has(header)) {
      matchedColumns.push(header);
      return header as QuestionKey;
    }
    const ci = ALL_CSV_HEADERS.find((k) => k.toLowerCase() === header.toLowerCase());
    if (ci) {
      matchedColumns.push(ci);
      return ci;
    }
    if (header) ignoredColumns.push(header);
    return null;
  });

  if (matchedColumns.length === 0) {
    return {
      fileName,
      responses: [],
      matchedColumns: [],
      ignoredColumns,
      error: 'No matching questionnaire columns (e.g. Q1_Age, Q29_Adherence) were found.',
    };
  }

  const questionByKey = new Map(QUESTIONS.map((q) => [q.key, q]));
  const submittedAtIdx = rawHeaders.findIndex((h) => h.toLowerCase() === 'submittedat');
  const responses: StudyResponse[] = [];

  for (let r = 1; r < matrix.length; r += 1) {
    const cells = matrix[r];
    const answers: QuestionnaireAnswers = {};
    let hasData = false;

    for (let c = 0; c < headerMapping.length; c += 1) {
      const key = headerMapping[c];
      if (!key) continue;
      const rawVal = cells[c] ?? '';
      const q = questionByKey.get(key);
      const val = q ? normalizeOptionValue(q, rawVal) : rawVal.trim();
      if (val) {
        answers[key] = val;
        hasData = true;
      }
    }

    if (hasData) {
      const customTime =
        submittedAtIdx >= 0 && cells[submittedAtIdx]?.trim()
          ? new Date(cells[submittedAtIdx].trim())
          : null;
      const validIso =
        customTime && !Number.isNaN(customTime.getTime())
          ? customTime.toISOString()
          : new Date().toISOString();
      responses.push(createResponseRecord(answers, 'csv', fileName, validIso));
    }
  }

  return {
    fileName,
    responses,
    matchedColumns,
    ignoredColumns,
  };
}

export function exportResponsesToCSV(responses: StudyResponse[]): string {
  const esc = (v: string | undefined) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const headers = ['Response_ID', 'Submitted_At', 'Source', ...ALL_CSV_HEADERS];
  const lines = [headers.map(esc).join(',')];

  for (const r of responses) {
    const row = [
      r.id,
      r.submittedAt,
      r.source,
      ...ALL_CSV_HEADERS.map((key) => r.answers[key] ?? ''),
    ];
    lines.push(row.map(esc).join(','));
  }

  return '\ufeff' + lines.join('\r\n');
}

export function triggerFileDownload(content: string, fileName: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function applyFilters(responses: StudyResponse[], filters: FilterState): StudyResponse[] {
  return responses.filter((r) => {
    if (filters.age !== 'all' && r.answers.Q1_Age !== filters.age) return false;
    if (filters.sex !== 'all' && r.answers.Q2_Sex !== filters.sex) return false;
    if (filters.residence !== 'all' && r.answers.Q5_Residence !== filters.residence) return false;
    if (filters.adherence !== 'all' && r.answers.Q29_Adherence !== filters.adherence) return false;
    return true;
  });
}

export interface DistributionRow {
  label: string;
  count: number;
  pct: number;
}

export function getDistribution(
  responses: StudyResponse[],
  key: QuestionKey,
  orderedOptions?: string[]
): { rows: DistributionRow[]; answered: number; missing: number } {
  const counts = new Map<string, number>();
  let answered = 0;

  for (const r of responses) {
    const val = (r.answers[key] ?? '').trim();
    if (!val) continue;
    answered += 1;
    counts.set(val, (counts.get(val) ?? 0) + 1);
  }

  const rows: DistributionRow[] = [];
  const used = new Set<string>();

  if (orderedOptions) {
    for (const opt of orderedOptions) {
      const count = counts.get(opt) ?? 0;
      used.add(opt);
      rows.push({
        label: opt,
        count,
        pct: answered > 0 ? Math.round((count / answered) * 1000) / 10 : 0,
      });
    }
  }

  for (const [label, count] of counts.entries()) {
    if (!used.has(label)) {
      rows.push({
        label,
        count,
        pct: answered > 0 ? Math.round((count / answered) * 1000) / 10 : 0,
      });
    }
  }

  return {
    rows,
    answered,
    missing: responses.length - answered,
  };
}

export function pctOf(count: number, total: number): string {
  if (total === 0) return '0.0%';
  return `${((count / total) * 100).toFixed(1)}%`;
}

export function formatShortTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export interface ThemeFrequency {
  theme: string;
  count: number;
  pct: number;
  matches: StudyResponse[];
}

const QUALITATIVE_THEMES: { theme: string; keywords: string[] }[] = [
  { theme: 'Reminders & Alarms', keywords: ['remind', 'alarm', 'phone', 'sms', 'message', 'text', 'notification'] },
  { theme: 'Privacy & Stigma Reduction', keywords: ['privacy', 'private', 'stigma', 'secret', 'confidential', 'room', 'hide', 'disclos', 'judgment'] },
  { theme: 'School-Friendly Scheduling', keywords: ['school', 'weekend', 'saturday', 'holiday', 'exam', 'boarding', 'class', 'evening'] },
  { theme: 'Transport & Access Support', keywords: ['transport', 'fare', 'bus', 'distance', 'money', 'cost', 'travel', 'refill', 'multi-month'] },
  { theme: 'Peer & Family Support', keywords: ['peer', 'friend', 'family', 'parent', 'guardian', 'support', 'group', 'club', 'teen'] },
  { theme: 'Counselling & Youth-Friendly Care', keywords: ['counsel', 'nurse', 'doctor', 'friendly', 'wait', 'queue', 'listen', 'kind', 'education'] },
  { theme: 'Side Effects & Simpler Regimens', keywords: ['side effect', 'pill', 'tablet', 'injection', 'smaller', 'once', 'food', 'nausea', 'tired'] },
];

export function extractSuggestionThemes(responses: StudyResponse[]): ThemeFrequency[] {
  const withText = responses.filter((r) => (r.answers.Q30_Suggestions ?? '').trim().length > 0);
  const total = withText.length;

  return QUALITATIVE_THEMES.map(({ theme, keywords }) => {
    const matches = withText.filter((r) => {
      const text = (r.answers.Q30_Suggestions ?? '').toLowerCase();
      return keywords.some((kw) => text.includes(kw));
    });
    return {
      theme,
      count: matches.length,
      pct: total > 0 ? Math.round((matches.length / total) * 100) : 0,
      matches,
    };
  })
    .filter((t) => t.count > 0)
    .sort((a, b) => b.count - a.count);
}

/** Clearly labeled synthetic preview dataset strictly for demonstrating charts when requested by the user. */
export function buildSampleResponses(): StudyResponse[] {
  const raw: QuestionnaireAnswers[] = [
    { Q1_Age: '13–15 years', Q2_Sex: 'Female', Q3_Schooling: 'Secondary school', Q4_Living: 'Mother', Q5_Residence: 'Urban', Q6_Understand_why: 'Yes', Q7_Forgotten: 'Rarely', Q8_Forget_reason: 'School activities', Q9_Side_effects: 'No', Q11_Tired: 'Sometimes', Q12_Consistent_importance: 'Yes', Q13_Support_person: 'Yes', Q14_Main_support: 'Parent', Q15_Fear_disclosure: 'Yes', Q16_Fear_missed: 'No', Q17_School_difficulty: 'Yes', Q18_Family_support: 'Always', Q19_Travel_time: '30–60 minutes', Q20_Transport_cost: 'No', Q21_Worker_attitude: 'Very supportive', Q22_Privacy: 'Always', Q23_Counselling: 'Very satisfied', Q24_Waiting_time: 'No', Q25_Appointment_conflict: 'Yes', Q26_Missed_7_days: 'None', Q27_Missed_appointment: 'No', Q28_Main_reason: 'School activities', Q29_Adherence: 'Very good', Q30_Suggestions: 'Saturday clinic appointments so students do not miss classes during the week.' },
    { Q1_Age: '16–17 years', Q2_Sex: 'Male', Q3_Schooling: 'Secondary school', Q4_Living: 'Both parents', Q5_Residence: 'Rural', Q6_Understand_why: 'Yes', Q7_Forgotten: 'Sometimes', Q8_Forget_reason: 'Lack of reminder', Q9_Side_effects: 'Yes', Q10_Side_effects_missed: 'No', Q11_Tired: 'Sometimes', Q12_Consistent_importance: 'Yes', Q13_Support_person: 'Yes', Q14_Main_support: 'Parent', Q15_Fear_disclosure: 'Yes', Q16_Fear_missed: 'Yes', Q17_School_difficulty: 'Yes', Q18_Family_support: 'Always', Q19_Travel_time: '1–2 hours', Q20_Transport_cost: 'Yes', Q21_Worker_attitude: 'Supportive', Q22_Privacy: 'Sometimes', Q23_Counselling: 'Satisfied', Q24_Waiting_time: 'Yes', Q25_Appointment_conflict: 'Yes', Q26_Missed_7_days: 'Once', Q27_Missed_appointment: 'No', Q28_Main_reason: 'Fear of disclosure', Q29_Adherence: 'Good', Q30_Suggestions: 'Private waiting area for teenagers and discreet SMS reminder messages.' },
    { Q1_Age: '18–19 years', Q2_Sex: 'Female', Q3_Schooling: 'College/vocational training', Q4_Living: 'Guardian', Q5_Residence: 'Urban', Q6_Understand_why: 'Yes', Q7_Forgotten: 'Never', Q8_Forget_reason: 'Busy schedule', Q9_Side_effects: 'No', Q11_Tired: 'Never', Q12_Consistent_importance: 'Yes', Q13_Support_person: 'Yes', Q14_Main_support: 'Guardian', Q15_Fear_disclosure: 'No', Q16_Fear_missed: 'No', Q17_School_difficulty: 'No', Q18_Family_support: 'Always', Q19_Travel_time: 'Less than 30 minutes', Q20_Transport_cost: 'No', Q21_Worker_attitude: 'Very supportive', Q22_Privacy: 'Always', Q23_Counselling: 'Very satisfied', Q24_Waiting_time: 'No', Q25_Appointment_conflict: 'No', Q26_Missed_7_days: 'None', Q27_Missed_appointment: 'No', Q28_Main_reason: 'Forgot', Q29_Adherence: 'Very good', Q30_Suggestions: 'Keep adolescent peer support groups active every month.' },
    { Q1_Age: '16–17 years', Q2_Sex: 'Female', Q3_Schooling: 'Secondary school', Q4_Living: 'Guardian', Q5_Residence: 'Rural', Q6_Understand_why: 'Yes', Q7_Forgotten: 'Often', Q8_Forget_reason: 'Lack of reminder', Q9_Side_effects: 'Yes', Q10_Side_effects_missed: 'Yes', Q11_Tired: 'Often', Q12_Consistent_importance: 'Yes', Q13_Support_person: 'No', Q15_Fear_disclosure: 'Yes', Q16_Fear_missed: 'Yes', Q17_School_difficulty: 'Yes', Q18_Family_support: 'Rarely', Q19_Travel_time: 'More than 2 hours', Q20_Transport_cost: 'Yes', Q21_Worker_attitude: 'Not supportive', Q22_Privacy: 'Rarely', Q23_Counselling: 'Not satisfied', Q24_Waiting_time: 'Yes', Q25_Appointment_conflict: 'Yes', Q26_Missed_7_days: '2–3 times', Q27_Missed_appointment: 'Yes', Q28_Main_reason: 'Fear of disclosure', Q29_Adherence: 'Poor', Q30_Suggestions: 'Provide transport fare support and reduce clinic waiting time.' },
    { Q1_Age: '10–12 years', Q2_Sex: 'Male', Q3_Schooling: 'Primary school', Q4_Living: 'Both parents', Q5_Residence: 'Urban', Q6_Understand_why: 'Yes', Q7_Forgotten: 'Never', Q9_Side_effects: 'No', Q11_Tired: 'Never', Q12_Consistent_importance: 'Yes', Q13_Support_person: 'Yes', Q14_Main_support: 'Parent', Q15_Fear_disclosure: 'No', Q16_Fear_missed: 'No', Q17_School_difficulty: 'No', Q18_Family_support: 'Always', Q19_Travel_time: 'Less than 30 minutes', Q20_Transport_cost: 'No', Q21_Worker_attitude: 'Very supportive', Q22_Privacy: 'Always', Q23_Counselling: 'Very satisfied', Q24_Waiting_time: 'No', Q25_Appointment_conflict: 'No', Q26_Missed_7_days: 'None', Q27_Missed_appointment: 'No', Q29_Adherence: 'Very good', Q30_Suggestions: 'Smaller tablets and friendly nurses.' },
    { Q1_Age: '13–15 years', Q2_Sex: 'Male', Q3_Schooling: 'Secondary school', Q4_Living: 'Father', Q5_Residence: 'Rural', Q6_Understand_why: 'Not sure', Q7_Forgotten: 'Sometimes', Q8_Forget_reason: 'Sleeping', Q9_Side_effects: 'Yes', Q10_Side_effects_missed: 'Yes', Q11_Tired: 'Often', Q12_Consistent_importance: 'Not sure', Q13_Support_person: 'Yes', Q14_Main_support: 'Sibling', Q15_Fear_disclosure: 'Yes', Q16_Fear_missed: 'Yes', Q17_School_difficulty: 'Yes', Q18_Family_support: 'Sometimes', Q19_Travel_time: '1–2 hours', Q20_Transport_cost: 'Yes', Q21_Worker_attitude: 'Supportive', Q22_Privacy: 'Sometimes', Q23_Counselling: 'Satisfied', Q24_Waiting_time: 'Yes', Q25_Appointment_conflict: 'Yes', Q26_Missed_7_days: '2–3 times', Q27_Missed_appointment: 'Yes', Q28_Main_reason: 'Side effects', Q29_Adherence: 'Fair', Q30_Suggestions: 'Better counselling on managing nausea and evening alarms.' },
    { Q1_Age: '18–19 years', Q2_Sex: 'Male', Q3_Schooling: 'Not currently in school', Q4_Living: 'Other', Q4_Other: 'Lives with older cousin', Q5_Residence: 'Urban', Q6_Understand_why: 'Yes', Q7_Forgotten: 'Sometimes', Q8_Forget_reason: 'Travelling', Q9_Side_effects: 'No', Q11_Tired: 'Sometimes', Q12_Consistent_importance: 'Yes', Q13_Support_person: 'No', Q15_Fear_disclosure: 'Yes', Q16_Fear_missed: 'No', Q17_School_difficulty: 'Not applicable', Q18_Family_support: 'Sometimes', Q19_Travel_time: '30–60 minutes', Q20_Transport_cost: 'Yes', Q21_Worker_attitude: 'Supportive', Q22_Privacy: 'Always', Q23_Counselling: 'Satisfied', Q24_Waiting_time: 'Yes', Q25_Appointment_conflict: 'No', Q26_Missed_7_days: 'Once', Q27_Missed_appointment: 'No', Q28_Main_reason: 'Travel', Q29_Adherence: 'Good', Q30_Suggestions: 'Multi-month refills so work travel does not cause missed doses.' },
    { Q1_Age: '16–17 years', Q2_Sex: 'Female', Q3_Schooling: 'Secondary school', Q4_Living: 'Mother', Q5_Residence: 'Urban', Q6_Understand_why: 'Yes', Q7_Forgotten: 'Rarely', Q8_Forget_reason: 'Busy schedule', Q9_Side_effects: 'No', Q11_Tired: 'Sometimes', Q12_Consistent_importance: 'Yes', Q13_Support_person: 'Yes', Q14_Main_support: 'Friend/peer', Q15_Fear_disclosure: 'Yes', Q16_Fear_missed: 'No', Q17_School_difficulty: 'Yes', Q18_Family_support: 'Always', Q19_Travel_time: '30–60 minutes', Q20_Transport_cost: 'No', Q21_Worker_attitude: 'Very supportive', Q22_Privacy: 'Always', Q23_Counselling: 'Very satisfied', Q24_Waiting_time: 'No', Q25_Appointment_conflict: 'Yes', Q26_Missed_7_days: 'None', Q27_Missed_appointment: 'No', Q28_Main_reason: 'Forgot', Q29_Adherence: 'Very good', Q30_Suggestions: 'Phone alarm reminders and supportive teen clubs.' },
    { Q1_Age: '13–15 years', Q2_Sex: 'Female', Q3_Schooling: 'Secondary school', Q4_Living: 'Both parents', Q5_Residence: 'Rural', Q6_Understand_why: 'Yes', Q7_Forgotten: 'Rarely', Q8_Forget_reason: 'School activities', Q9_Side_effects: 'No', Q11_Tired: 'Never', Q12_Consistent_importance: 'Yes', Q13_Support_person: 'Yes', Q14_Main_support: 'Parent', Q15_Fear_disclosure: 'No', Q16_Fear_missed: 'No', Q17_School_difficulty: 'No', Q18_Family_support: 'Always', Q19_Travel_time: '1–2 hours', Q20_Transport_cost: 'Yes', Q21_Worker_attitude: 'Supportive', Q22_Privacy: 'Always', Q23_Counselling: 'Satisfied', Q24_Waiting_time: 'Yes', Q25_Appointment_conflict: 'No', Q26_Missed_7_days: 'None', Q27_Missed_appointment: 'No', Q28_Main_reason: 'School activities', Q29_Adherence: 'Good', Q30_Suggestions: 'Holiday refills during boarding school terms.' },
    { Q1_Age: '18–19 years', Q2_Sex: 'Female', Q3_Schooling: 'College/vocational training', Q4_Living: 'Mother', Q5_Residence: 'Urban', Q6_Understand_why: 'Yes', Q7_Forgotten: 'Often', Q8_Forget_reason: 'Busy schedule', Q9_Side_effects: 'Yes', Q10_Side_effects_missed: 'No', Q11_Tired: 'Often', Q12_Consistent_importance: 'Yes', Q13_Support_person: 'Yes', Q14_Main_support: 'Healthcare worker', Q15_Fear_disclosure: 'Yes', Q16_Fear_missed: 'Yes', Q17_School_difficulty: 'Yes', Q18_Family_support: 'Sometimes', Q19_Travel_time: '30–60 minutes', Q20_Transport_cost: 'No', Q21_Worker_attitude: 'Supportive', Q22_Privacy: 'Sometimes', Q23_Counselling: 'Satisfied', Q24_Waiting_time: 'Yes', Q25_Appointment_conflict: 'Yes', Q26_Missed_7_days: '2–3 times', Q27_Missed_appointment: 'No', Q28_Main_reason: 'Fear of disclosure', Q29_Adherence: 'Fair', Q30_Suggestions: 'Ensure confidentiality in college dorms and offer weekend clinics.' },
    { Q1_Age: '10–12 years', Q2_Sex: 'Female', Q3_Schooling: 'Primary school', Q4_Living: 'Guardian', Q5_Residence: 'Rural', Q6_Understand_why: 'Not sure', Q7_Forgotten: 'Rarely', Q8_Forget_reason: 'Sleeping', Q9_Side_effects: 'No', Q11_Tired: 'Sometimes', Q12_Consistent_importance: 'Yes', Q13_Support_person: 'Yes', Q14_Main_support: 'Guardian', Q15_Fear_disclosure: 'Not sure', Q16_Fear_missed: 'No', Q17_School_difficulty: 'No', Q18_Family_support: 'Always', Q19_Travel_time: '1–2 hours', Q20_Transport_cost: 'Yes', Q21_Worker_attitude: 'Very supportive', Q22_Privacy: 'Always', Q23_Counselling: 'Very satisfied', Q24_Waiting_time: 'Yes', Q25_Appointment_conflict: 'No', Q26_Missed_7_days: 'None', Q27_Missed_appointment: 'No', Q28_Main_reason: 'Forgot', Q29_Adherence: 'Good', Q30_Suggestions: 'Keep reminding caregivers and reduce morning queue time.' },
    { Q1_Age: '16–17 years', Q2_Sex: 'Male', Q3_Schooling: 'Secondary school', Q4_Living: 'Both parents', Q5_Residence: 'Urban', Q6_Understand_why: 'Yes', Q7_Forgotten: 'Rarely', Q8_Forget_reason: 'School activities', Q9_Side_effects: 'No', Q11_Tired: 'Never', Q12_Consistent_importance: 'Yes', Q13_Support_person: 'Yes', Q14_Main_support: 'Parent', Q15_Fear_disclosure: 'No', Q16_Fear_missed: 'No', Q17_School_difficulty: 'No', Q18_Family_support: 'Always', Q19_Travel_time: 'Less than 30 minutes', Q20_Transport_cost: 'No', Q21_Worker_attitude: 'Very supportive', Q22_Privacy: 'Always', Q23_Counselling: 'Very satisfied', Q24_Waiting_time: 'No', Q25_Appointment_conflict: 'No', Q26_Missed_7_days: 'None', Q27_Missed_appointment: 'No', Q28_Main_reason: 'Forgot', Q29_Adherence: 'Very good', Q30_Suggestions: 'Simple once-daily pill timing and sports peer mentors.' },
    { Q1_Age: '13–15 years', Q2_Sex: 'Male', Q3_Schooling: 'Secondary school', Q4_Living: 'Guardian', Q5_Residence: 'Rural', Q6_Understand_why: 'No', Q7_Forgotten: 'Often', Q8_Forget_reason: 'Lack of reminder', Q9_Side_effects: 'Yes', Q10_Side_effects_missed: 'Yes', Q11_Tired: 'Often', Q12_Consistent_importance: 'No', Q13_Support_person: 'No', Q15_Fear_disclosure: 'Yes', Q16_Fear_missed: 'Yes', Q17_School_difficulty: 'Yes', Q18_Family_support: 'Never', Q19_Travel_time: 'More than 2 hours', Q20_Transport_cost: 'Yes', Q21_Worker_attitude: 'Not supportive', Q22_Privacy: 'Never', Q23_Counselling: 'Very dissatisfied', Q24_Waiting_time: 'Yes', Q25_Appointment_conflict: 'Yes', Q26_Missed_7_days: '4 or more times', Q27_Missed_appointment: 'Yes', Q28_Main_reason: 'Lack of medication', Q29_Adherence: 'Poor', Q30_Suggestions: 'Need kind staff, private room, and help with bus fare.' },
    { Q1_Age: '18–19 years', Q2_Sex: 'Prefer not to say', Q3_Schooling: 'Not currently in school', Q4_Living: 'Mother', Q5_Residence: 'Urban', Q6_Understand_why: 'Yes', Q7_Forgotten: 'Sometimes', Q8_Forget_reason: 'Busy schedule', Q9_Side_effects: 'No', Q11_Tired: 'Sometimes', Q12_Consistent_importance: 'Yes', Q13_Support_person: 'Yes', Q14_Main_support: 'Friend/peer', Q15_Fear_disclosure: 'Yes', Q16_Fear_missed: 'No', Q17_School_difficulty: 'Not applicable', Q18_Family_support: 'Sometimes', Q19_Travel_time: '30–60 minutes', Q20_Transport_cost: 'No', Q21_Worker_attitude: 'Supportive', Q22_Privacy: 'Sometimes', Q23_Counselling: 'Satisfied', Q24_Waiting_time: 'No', Q25_Appointment_conflict: 'No', Q26_Missed_7_days: 'Once', Q27_Missed_appointment: 'No', Q28_Main_reason: 'Forgot', Q29_Adherence: 'Good', Q30_Suggestions: 'SMS reminders and youth-friendly evening hours.' },
    { Q1_Age: '16–17 years', Q2_Sex: 'Female', Q3_Schooling: 'Secondary school', Q4_Living: 'Both parents', Q5_Residence: 'Rural', Q6_Understand_why: 'Yes', Q7_Forgotten: 'Sometimes', Q8_Forget_reason: 'Travelling', Q9_Side_effects: 'No', Q11_Tired: 'Sometimes', Q12_Consistent_importance: 'Yes', Q13_Support_person: 'Yes', Q14_Main_support: 'Parent', Q15_Fear_disclosure: 'No', Q16_Fear_missed: 'No', Q17_School_difficulty: 'Yes', Q18_Family_support: 'Always', Q19_Travel_time: '1–2 hours', Q20_Transport_cost: 'Yes', Q21_Worker_attitude: 'Supportive', Q22_Privacy: 'Always', Q23_Counselling: 'Very satisfied', Q24_Waiting_time: 'Yes', Q25_Appointment_conflict: 'Yes', Q26_Missed_7_days: 'None', Q27_Missed_appointment: 'No', Q28_Main_reason: 'Travel', Q29_Adherence: 'Good', Q30_Suggestions: 'Longer medication refills during school terms.' },
    { Q1_Age: '13–15 years', Q2_Sex: 'Female', Q3_Schooling: 'Secondary school', Q4_Living: 'Mother', Q5_Residence: 'Urban', Q6_Understand_why: 'Yes', Q7_Forgotten: 'Rarely', Q8_Forget_reason: 'Sleeping', Q9_Side_effects: 'Not sure', Q11_Tired: 'Sometimes', Q12_Consistent_importance: 'Yes', Q13_Support_person: 'Yes', Q14_Main_support: 'Parent', Q15_Fear_disclosure: 'Yes', Q16_Fear_missed: 'No', Q17_School_difficulty: 'No', Q18_Family_support: 'Always', Q19_Travel_time: 'Less than 30 minutes', Q20_Transport_cost: 'No', Q21_Worker_attitude: 'Very supportive', Q22_Privacy: 'Always', Q23_Counselling: 'Very satisfied', Q24_Waiting_time: 'No', Q25_Appointment_conflict: 'No', Q26_Missed_7_days: 'None', Q27_Missed_appointment: 'No', Q28_Main_reason: 'Forgot', Q29_Adherence: 'Very good', Q30_Suggestions: 'Support groups and daily text message reminders.' },
    { Q1_Age: '16–17 years', Q2_Sex: 'Male', Q3_Schooling: 'Secondary school', Q4_Living: 'Father', Q5_Residence: 'Rural', Q6_Understand_why: 'Yes', Q7_Forgotten: 'Sometimes', Q8_Forget_reason: 'Other', Q8_Other: 'Felt healthy that week', Q9_Side_effects: 'Yes', Q10_Side_effects_missed: 'No', Q11_Tired: 'Often', Q12_Consistent_importance: 'Yes', Q13_Support_person: 'Yes', Q14_Main_support: 'Healthcare worker', Q15_Fear_disclosure: 'Yes', Q16_Fear_missed: 'Yes', Q17_School_difficulty: 'Yes', Q18_Family_support: 'Rarely', Q19_Travel_time: '1–2 hours', Q20_Transport_cost: 'Yes', Q21_Worker_attitude: 'Supportive', Q22_Privacy: 'Sometimes', Q23_Counselling: 'Satisfied', Q24_Waiting_time: 'Yes', Q25_Appointment_conflict: 'Yes', Q26_Missed_7_days: 'Once', Q27_Missed_appointment: 'Yes', Q28_Main_reason: 'Felt better', Q29_Adherence: 'Fair', Q30_Suggestions: 'Honest education on why pills continue even when feeling well.' },
    { Q1_Age: '10–12 years', Q2_Sex: 'Male', Q3_Schooling: 'Primary school', Q4_Living: 'Mother', Q5_Residence: 'Urban', Q6_Understand_why: 'Yes', Q7_Forgotten: 'Never', Q9_Side_effects: 'No', Q11_Tired: 'Never', Q12_Consistent_importance: 'Yes', Q13_Support_person: 'Yes', Q14_Main_support: 'Parent', Q15_Fear_disclosure: 'No', Q16_Fear_missed: 'No', Q17_School_difficulty: 'No', Q18_Family_support: 'Always', Q19_Travel_time: 'Less than 30 minutes', Q20_Transport_cost: 'No', Q21_Worker_attitude: 'Very supportive', Q22_Privacy: 'Always', Q23_Counselling: 'Very satisfied', Q24_Waiting_time: 'No', Q25_Appointment_conflict: 'No', Q26_Missed_7_days: 'None', Q27_Missed_appointment: 'No', Q29_Adherence: 'Very good', Q30_Suggestions: 'Encourage parents and keep clinic visits short.' },
    { Q1_Age: '18–19 years', Q2_Sex: 'Female', Q3_Schooling: 'College/vocational training', Q4_Living: 'Both parents', Q5_Residence: 'Rural', Q6_Understand_why: 'Yes', Q7_Forgotten: 'Rarely', Q8_Forget_reason: 'Travelling', Q9_Side_effects: 'No', Q11_Tired: 'Sometimes', Q12_Consistent_importance: 'Yes', Q13_Support_person: 'Yes', Q14_Main_support: 'Sibling', Q15_Fear_disclosure: 'No', Q16_Fear_missed: 'No', Q17_School_difficulty: 'No', Q18_Family_support: 'Always', Q19_Travel_time: '30–60 minutes', Q20_Transport_cost: 'No', Q21_Worker_attitude: 'Very supportive', Q22_Privacy: 'Always', Q23_Counselling: 'Satisfied', Q24_Waiting_time: 'Yes', Q25_Appointment_conflict: 'No', Q26_Missed_7_days: 'None', Q27_Missed_appointment: 'No', Q28_Main_reason: 'Travel', Q29_Adherence: 'Very good', Q30_Suggestions: 'Faster pharmacy queue and discreet packaging.' },
    { Q1_Age: '13–15 years', Q2_Sex: 'Male', Q3_Schooling: 'Secondary school', Q4_Living: 'Guardian', Q5_Residence: 'Urban', Q6_Understand_why: 'Yes', Q7_Forgotten: 'Sometimes', Q8_Forget_reason: 'School activities', Q9_Side_effects: 'Yes', Q10_Side_effects_missed: 'Yes', Q11_Tired: 'Often', Q12_Consistent_importance: 'Yes', Q13_Support_person: 'Yes', Q14_Main_support: 'Guardian', Q15_Fear_disclosure: 'Yes', Q16_Fear_missed: 'Yes', Q17_School_difficulty: 'Yes', Q18_Family_support: 'Sometimes', Q19_Travel_time: '30–60 minutes', Q20_Transport_cost: 'No', Q21_Worker_attitude: 'Supportive', Q22_Privacy: 'Sometimes', Q23_Counselling: 'Satisfied', Q24_Waiting_time: 'Yes', Q25_Appointment_conflict: 'Yes', Q26_Missed_7_days: '2–3 times', Q27_Missed_appointment: 'Yes', Q28_Main_reason: 'School activities', Q29_Adherence: 'Fair', Q30_Suggestions: 'Allow confidential nurse visits at school for evening doses.' },
    { Q1_Age: '16–17 years', Q2_Sex: 'Female', Q3_Schooling: 'Not currently in school', Q4_Living: 'Other', Q4_Other: 'Grandmother', Q5_Residence: 'Rural', Q6_Understand_why: 'Not sure', Q7_Forgotten: 'Often', Q8_Forget_reason: 'Lack of reminder', Q9_Side_effects: 'Yes', Q10_Side_effects_missed: 'No', Q11_Tired: 'Often', Q12_Consistent_importance: 'Yes', Q13_Support_person: 'No', Q15_Fear_disclosure: 'Yes', Q16_Fear_missed: 'Yes', Q17_School_difficulty: 'Not applicable', Q18_Family_support: 'Rarely', Q19_Travel_time: 'More than 2 hours', Q20_Transport_cost: 'Yes', Q21_Worker_attitude: 'Not supportive', Q22_Privacy: 'Rarely', Q23_Counselling: 'Not satisfied', Q24_Waiting_time: 'Yes', Q25_Appointment_conflict: 'No', Q26_Missed_7_days: '4 or more times', Q27_Missed_appointment: 'Yes', Q28_Main_reason: 'Side effects', Q29_Adherence: 'Poor', Q30_Suggestions: 'Help with transport money and private counselling sessions.' },
    { Q1_Age: '13–15 years', Q2_Sex: 'Female', Q3_Schooling: 'Primary school', Q4_Living: 'Both parents', Q5_Residence: 'Urban', Q6_Understand_why: 'Yes', Q7_Forgotten: 'Never', Q9_Side_effects: 'No', Q11_Tired: 'Never', Q12_Consistent_importance: 'Yes', Q13_Support_person: 'Yes', Q14_Main_support: 'Parent', Q15_Fear_disclosure: 'No', Q16_Fear_missed: 'No', Q17_School_difficulty: 'No', Q18_Family_support: 'Always', Q19_Travel_time: 'Less than 30 minutes', Q20_Transport_cost: 'No', Q21_Worker_attitude: 'Very supportive', Q22_Privacy: 'Always', Q23_Counselling: 'Very satisfied', Q24_Waiting_time: 'No', Q25_Appointment_conflict: 'No', Q26_Missed_7_days: 'None', Q27_Missed_appointment: 'No', Q29_Adherence: 'Very good', Q30_Suggestions: 'Peer activities that make clinic days welcoming.' },
    { Q1_Age: '18–19 years', Q2_Sex: 'Male', Q3_Schooling: 'College/vocational training', Q4_Living: 'Both parents', Q5_Residence: 'Urban', Q6_Understand_why: 'Yes', Q7_Forgotten: 'Rarely', Q8_Forget_reason: 'Busy schedule', Q9_Side_effects: 'No', Q11_Tired: 'Sometimes', Q12_Consistent_importance: 'Yes', Q13_Support_person: 'Yes', Q14_Main_support: 'Friend/peer', Q15_Fear_disclosure: 'No', Q16_Fear_missed: 'No', Q17_School_difficulty: 'No', Q18_Family_support: 'Always', Q19_Travel_time: '30–60 minutes', Q20_Transport_cost: 'No', Q21_Worker_attitude: 'Very supportive', Q22_Privacy: 'Always', Q23_Counselling: 'Very satisfied', Q24_Waiting_time: 'No', Q25_Appointment_conflict: 'No', Q26_Missed_7_days: 'None', Q27_Missed_appointment: 'No', Q28_Main_reason: 'Forgot', Q29_Adherence: 'Good', Q30_Suggestions: 'Mobile app reminders without sensitive wording.' },
    { Q1_Age: '16–17 years', Q2_Sex: 'Male', Q3_Schooling: 'Secondary school', Q4_Living: 'Mother', Q5_Residence: 'Rural', Q6_Understand_why: 'Yes', Q7_Forgotten: 'Sometimes', Q8_Forget_reason: 'Sleeping', Q9_Side_effects: 'No', Q11_Tired: 'Sometimes', Q12_Consistent_importance: 'Yes', Q13_Support_person: 'Yes', Q14_Main_support: 'Parent', Q15_Fear_disclosure: 'Yes', Q16_Fear_missed: 'No', Q17_School_difficulty: 'Yes', Q18_Family_support: 'Always', Q19_Travel_time: '1–2 hours', Q20_Transport_cost: 'Yes', Q21_Worker_attitude: 'Supportive', Q22_Privacy: 'Always', Q23_Counselling: 'Satisfied', Q24_Waiting_time: 'Yes', Q25_Appointment_conflict: 'Yes', Q26_Missed_7_days: 'Once', Q27_Missed_appointment: 'No', Q28_Main_reason: 'School activities', Q29_Adherence: 'Good', Q30_Suggestions: 'Weekend adolescent clinic days and reminder alarms.' },
  ];

  const baseTime = Date.now() - raw.length * 42 * 60 * 1000;
  return raw.map((answers, idx) =>
    createResponseRecord(
      answers,
      'sample',
      'Synthetic Preview Dataset',
      new Date(baseTime + idx * 42 * 60 * 1000).toISOString()
    )
  );
}
