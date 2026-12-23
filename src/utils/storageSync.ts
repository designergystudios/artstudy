import { QuestionnaireAnswers, StudyResponse } from '../data/questionnaireSchema';

const STORAGE_KEY = 'art_adherence_study_responses_v1';
const DRAFT_KEY = 'art_adherence_questionnaire_draft_v1'; // Matches original HTML form key!
const CHANNEL_NAME = 'art_adherence_live_sync_v1';

export type SyncEventType = 'added' | 'batch_imported' | 'deleted' | 'cleared' | 'external_update';

export interface SyncMessage {
  type: SyncEventType;
  count: number;
  timestamp: string;
  senderId: string;
}

const TAB_ID = `tab_${Math.random().toString(36).slice(2, 10)}`;

export function loadStoredResponses(): StudyResponse[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredResponses(responses: StudyResponse[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(responses));
    return true;
  } catch {
    return false;
  }
}

export function loadFormDraft(): QuestionnaireAnswers {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveFormDraft(draft: QuestionnaireAnswers): boolean {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function clearFormDraft(): void {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

export function createSyncChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  try {
    return new BroadcastChannel(CHANNEL_NAME);
  } catch {
    return null;
  }
}

export function broadcastSync(channel: BroadcastChannel | null, type: SyncEventType, count: number): void {
  if (!channel) return;
  try {
    const msg: SyncMessage = {
      type,
      count,
      timestamp: new Date().toISOString(),
      senderId: TAB_ID,
    };
    channel.postMessage(msg);
  } catch {
    // Ignore postMessage failures
  }
}

export function isOtherTabMessage(msg: SyncMessage): boolean {
  return Boolean(msg && msg.senderId && msg.senderId !== TAB_ID);
}

export { STORAGE_KEY, DRAFT_KEY };
