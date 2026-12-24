import { jsPDF } from 'jspdf';
import {
  ALL_CSV_HEADERS,
  BIO_FIELDS,
  QUESTIONS,
  SECTIONS,
  STUDY_META,
  StudyResponse,
} from '../data/questionnaireSchema';
import { triggerFileDownload } from './csvAndStats';

/**
 * Assigns chronological 1-based survey numbers based on time surveyed
 * (Survey #1 is the earliest recorded response).
 */
export function assignSurveyNumbers(responses: StudyResponse[]): Map<string, number> {
  const ordered = [...responses].sort((a, b) => {
    const tA = new Date(a.submittedAt).getTime();
    const tB = new Date(b.submittedAt).getTime();
    if (!Number.isNaN(tA) && !Number.isNaN(tB) && tA !== tB) return tA - tB;
    return a.id.localeCompare(b.id);
  });

  const map = new Map<string, number>();
  ordered.forEach((r, index) => {
    map.set(r.id, index + 1);
  });
  return map;
}

export function getFirstSurvey(
  responses: StudyResponse[],
  numberMap: Map<string, number>
): { response: StudyResponse; number: number } | null {
  if (responses.length === 0) return null;
  const first = responses.find((r) => numberMap.get(r.id) === 1);
  if (first) return { response: first, number: 1 };

  const sorted = [...responses].sort(
    (a, b) => (numberMap.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (numberMap.get(b.id) ?? Number.MAX_SAFE_INTEGER)
  );
  const top = sorted[0];
  return { response: top, number: numberMap.get(top.id) ?? 1 };
}

export function formatSurveyNumber(num: number | undefined): string {
  if (!num || num < 1) return '#—';
  return `Survey #${num}`;
}

export function formatSurveyDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function padNumber(num: number): string {
  return String(num).padStart(3, '0');
}

function safeFileSlug(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);
}

function csvEscape(value: string | number | undefined): string {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

export function exportNumberedBatchCSV(
  responses: StudyResponse[],
  numberMap: Map<string, number>
): void {
  const headers = ['Survey_Number', 'Response_ID', 'Surveyed_At', 'Source', ...ALL_CSV_HEADERS];
  const sorted = [...responses].sort(
    (a, b) => (numberMap.get(a.id) ?? 0) - (numberMap.get(b.id) ?? 0)
  );
  const lines = [headers.map(csvEscape).join(',')];

  for (const r of sorted) {
    const num = numberMap.get(r.id) ?? '';
    const row = [
      num,
      r.id,
      r.submittedAt,
      r.source,
      ...ALL_CSV_HEADERS.map((key) => r.answers[key] ?? ''),
    ];
    lines.push(row.map(csvEscape).join(','));
  }

  triggerFileDownload(
    `\ufeff${lines.join('\r\n')}`,
    `ART_adherence_surveys_${new Date().toISOString().slice(0, 10)}.csv`,
    'text/csv;charset=utf-8'
  );
}

export function exportSingleSurveyCSV(
  response: StudyResponse,
  surveyNumber: number
): void {
  const headers = ['Survey_Number', 'Response_ID', 'Surveyed_At', 'Source', ...ALL_CSV_HEADERS];
  const values = [
    surveyNumber,
    response.id,
    response.submittedAt,
    response.source,
    ...ALL_CSV_HEADERS.map((key) => response.answers[key] ?? ''),
  ];
  const csv = `\ufeff${headers.map(csvEscape).join(',')}\r\n${values.map(csvEscape).join(',')}`;
  const fileName = `Survey_${padNumber(surveyNumber)}_${safeFileSlug(response.id)}.csv`;
  triggerFileDownload(csv, fileName, 'text/csv;charset=utf-8');
}

export function exportSingleSurveyPDF(
  response: StudyResponse,
  surveyNumber: number
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 44;
  const maxContentWidth = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 48;

  let y = 48;

  const ensureSpace = (needed: number) => {
    if (y + needed > bottomLimit) {
      doc.addPage();
      y = 48;
    }
  };

  // Header band
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(23, 37, 54);
  doc.text(`Survey #${surveyNumber}`, marginX, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(23, 107, 135);
  doc.text(STUDY_META.facility + ' · ' + STUDY_META.location, pageWidth - marginX, y, {
    align: 'right',
  });

  y += 18;
  doc.setFontSize(9.5);
  doc.setTextColor(93, 107, 120);
  const titleLines = doc.splitTextToSize(STUDY_META.title, maxContentWidth);
  doc.text(titleLines, marginX, y);
  y += titleLines.length * 13 + 8;

  // Metadata line
  doc.setDrawColor(217, 225, 232);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 16;

  doc.setFontSize(9.5);
  doc.setTextColor(23, 37, 54);
  const sourceText =
    response.source === 'csv'
      ? `CSV Import${response.sourceLabel ? ` (${response.sourceLabel})` : ''}`
      : response.source === 'sample'
      ? 'Sample Preview'
      : 'Live Questionnaire Entry';

  doc.text(`Record ID: ${response.id}`, marginX, y);
  doc.text(`Surveyed: ${formatSurveyDateTime(response.submittedAt)}`, marginX + 180, y);
  y += 14;
  doc.setTextColor(93, 107, 120);
  doc.text(`Source: ${sourceText}`, marginX, y);
  const participantLabel = response.answers.Bio_Full_Name || response.answers.Bio_Participant_Code || 'Anonymous';
  doc.text(`Participant: ${participantLabel}`, marginX + 180, y);
  y += 18;

  doc.setDrawColor(217, 225, 232);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 22;

  // Participant Bio Data (printed if any bio field was entered)
  const enteredBio = BIO_FIELDS.filter((f) => (response.answers[f.key] ?? '').trim().length > 0);
  if (enteredBio.length > 0) {
    ensureSpace(48);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(23, 107, 135);
    doc.text('PARTICIPANT BIO DATA', marginX, y);
    y += 8;
    doc.setDrawColor(232, 238, 242);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 15;

    for (const field of enteredBio) {
      const value = (response.answers[field.key] ?? '').trim();
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      const labelText = `${field.label}:`;
      const valLines = doc.splitTextToSize(value, maxContentWidth - 135);
      ensureSpace(valLines.length * 13 + 6);
      doc.setTextColor(23, 37, 54);
      doc.text(labelText, marginX, y);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(45, 63, 82);
      doc.text(valLines, marginX + 135, y);
      y += valLines.length * 13 + 5;
    }
    y += 10;
  }

  // Sections A - E
  for (const section of SECTIONS) {
    ensureSpace(48);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(23, 107, 135);
    doc.text(`${section.code.toUpperCase()}: ${section.title}`, marginX, y);
    y += 8;

    doc.setDrawColor(232, 238, 242);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 15;

    const sectionQuestions = QUESTIONS.filter((q) => q.section === section.id);
    for (const q of sectionQuestions) {
      const answerRaw = (response.answers[q.key] ?? '').trim();
      const otherRaw = q.otherKey ? (response.answers[q.otherKey] ?? '').trim() : '';
      const displayAnswer = answerRaw
        ? otherRaw
          ? `${answerRaw} (${otherRaw})`
          : answerRaw
        : 'Not answered';

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      const qLines = doc.splitTextToSize(q.label, maxContentWidth);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      const aLines = doc.splitTextToSize(displayAnswer, maxContentWidth - 10);

      ensureSpace(qLines.length * 12 + aLines.length * 13 + 12);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(23, 37, 54);
      doc.text(qLines, marginX, y);
      y += qLines.length * 12;

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(answerRaw ? 45 : 148, answerRaw ? 63 : 163, answerRaw ? 82 : 184);
      doc.text(aLines, marginX + 10, y);
      y += aLines.length * 13 + 9;
    }

    y += 8;
  }

  // Page footers
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(134, 150, 165);
    doc.text(
      `Survey #${surveyNumber} · ${response.id} · ${STUDY_META.shortTitle}`,
      marginX,
      pageHeight - 24
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 24, {
      align: 'right',
    });
  }

  const fileName = `Survey_${padNumber(surveyNumber)}_${safeFileSlug(response.id)}.pdf`;
  doc.save(fileName);
}

/** Calculates exact age in years from a YYYY-MM-DD date of birth and maps it to Q1_Age. */
export function computeAgeFromDob(dob: string): { age: number; expectedGroup: string | null } | null {
  if (!dob) return null;
  const parsed = new Date(`${dob}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - parsed.getFullYear();
  const monthDiff = today.getMonth() - parsed.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < parsed.getDate())) {
    age -= 1;
  }
  if (age < 0 || age > 120) return null;

  let expectedGroup: string | null = null;
  if (age >= 10 && age <= 12) expectedGroup = '10–12 years';
  else if (age >= 13 && age <= 15) expectedGroup = '13–15 years';
  else if (age >= 16 && age <= 17) expectedGroup = '16–17 years';
  else if (age >= 18 && age <= 19) expectedGroup = '18–19 years';

  return { age, expectedGroup };
}

/** Formats a single survey response (including any bio data) as clean shareable text. */
export function formatShareableResponseText(
  response: StudyResponse,
  surveyNumber: number
): string {
  const lines: string[] = [
    `${STUDY_META.shortTitle} — Survey #${surveyNumber}`,
    `Record ID: ${response.id}`,
    `Surveyed: ${formatSurveyDateTime(response.submittedAt)}`,
    '',
  ];

  const bioEntries = BIO_FIELDS.filter((f) => (response.answers[f.key] ?? '').trim().length > 0);
  if (bioEntries.length > 0) {
    lines.push('PARTICIPANT BIO DATA');
    for (const f of bioEntries) {
      lines.push(`- ${f.label}: ${response.answers[f.key]}`);
    }
    lines.push('');
  }

  for (const section of SECTIONS) {
    lines.push(`${section.code.toUpperCase()}: ${section.title}`);
    for (const q of QUESTIONS.filter((item) => item.section === section.id)) {
      const val = (response.answers[q.key] ?? '').trim();
      const other = q.otherKey ? (response.answers[q.otherKey] ?? '').trim() : '';
      const display = val ? (other ? `${val} (${other})` : val) : 'Not answered';
      lines.push(`- ${q.shortLabel}: ${display}`);
    }
    lines.push('');
  }

  return lines.join('\n').trim();
}
