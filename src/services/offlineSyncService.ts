import { RegionalTaskItem, RegionalTaskSubmission } from '../types/yariaEcosystem';

const LS_OFFLINE_PACKS = 'yaria_offline_learning_packs_v1';
const LS_OFFLINE_QUEUE = 'yaria_offline_sync_queue_v1';

export interface OfflineLearningPack {
  taskId: string;
  title: string;
  pathway: string;
  description: string;
  lessonSummary: string;
  quizQuestion: string;
  quizOptions: string[];
  correctOptionIndex: number;
  cachedAt: string;
}

export function cacheTasksForOfflineHub(tasks: RegionalTaskItem[]): OfflineLearningPack[] {
  const packs: OfflineLearningPack[] = tasks.map(t => ({
    taskId: t.id,
    title: t.title,
    pathway: t.pathway || 'Digital Literacy & Coding',
    description: t.description,
    lessonSummary: `Offline Study Pack for "${t.title}": Review the practical steps, test your solution on the shared hub computer, answer the quick check below, and save your submission locally until internet reconnects.`,
    quizQuestion: `What is the primary goal of "${t.title}"?`,
    quizOptions: [
      'Apply practical digital and engineering skills to solve a real community problem',
      'Memorize definitions without building anything',
      'Require every student to own a personal smartphone'
    ],
    correctOptionIndex: 0,
    cachedAt: new Date().toISOString()
  }));

  try {
    localStorage.setItem(LS_OFFLINE_PACKS, JSON.stringify(packs));
  } catch {}
  return packs;
}

export function getCachedOfflinePacks(): OfflineLearningPack[] {
  try {
    const raw = localStorage.getItem(LS_OFFLINE_PACKS);
    return raw ? (JSON.parse(raw) as OfflineLearningPack[]) : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineSubmission(submission: RegionalTaskSubmission): RegionalTaskSubmission[] {
  const current = getPendingOfflineSubmissions();
  const next = [submission, ...current.filter(s => s.id !== submission.id)];
  try {
    localStorage.setItem(LS_OFFLINE_QUEUE, JSON.stringify(next));
  } catch {}
  return next;
}

export function getPendingOfflineSubmissions(): RegionalTaskSubmission[] {
  try {
    const raw = localStorage.getItem(LS_OFFLINE_QUEUE);
    return raw ? (JSON.parse(raw) as RegionalTaskSubmission[]) : [];
  } catch {
    return [];
  }
}

export function clearSyncedOfflineSubmissions(syncedIds: string[]): RegionalTaskSubmission[] {
  const idSet = new Set(syncedIds);
  const remaining = getPendingOfflineSubmissions().filter(s => !idSet.has(s.id));
  try {
    localStorage.setItem(LS_OFFLINE_QUEUE, JSON.stringify(remaining));
  } catch {}
  return remaining;
}
