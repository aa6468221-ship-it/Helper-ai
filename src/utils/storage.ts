import type { HelperStoreState, StudentProfile } from '../types';

export const STORAGE_KEY = 'helper_edu_workspace_v1';

export const DEFAULT_PROFILE: StudentProfile = {
  name: '',
  academicLevel: 'Higher Secondary (Class 11–12)',
  boardOrUniversity: '',
  subjects: ['Mathematics', 'Physics', 'Chemistry', 'Computer Science'],
  preferredLanguage: 'English',
  learningStyle: 'Balanced with step-by-step examples',
  examGoals: '',
  defaultExplanationStyle: 'balanced',
  preferredModel: 'gemini-helium',
  reasoningLevel: 'minimal',
};

export const INITIAL_STORE_STATE: HelperStoreState = {
  version: 2,
  theme: 'light',
  profile: DEFAULT_PROFILE,
  conversations: [],
  testPapers: [],
  examResults: [],
  activeExamDraft: null,
  studyMaterials: [],
  savedItems: [],
};

export function loadStoreState(): HelperStoreState {
  if (typeof window === 'undefined') return INITIAL_STORE_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_STORE_STATE;
    const parsed = JSON.parse(raw) as Partial<HelperStoreState>;
    const needsSpeedMigration = (parsed.version ?? 1) < 2;
    const mergedProfile: StudentProfile = {
      ...DEFAULT_PROFILE,
      ...(parsed.profile ?? {}),
      subjects: Array.isArray(parsed.profile?.subjects)
        ? parsed.profile.subjects
        : DEFAULT_PROFILE.subjects,
      reasoningLevel:
        needsSpeedMigration && parsed.profile?.reasoningLevel === 'medium'
          ? 'minimal'
          : parsed.profile?.reasoningLevel ?? DEFAULT_PROFILE.reasoningLevel,
    };
    return {
      version: 2,
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      profile: mergedProfile,
      conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
      testPapers: Array.isArray(parsed.testPapers) ? parsed.testPapers : [],
      examResults: Array.isArray(parsed.examResults) ? parsed.examResults : [],
      activeExamDraft: parsed.activeExamDraft ?? null,
      studyMaterials: Array.isArray(parsed.studyMaterials) ? parsed.studyMaterials : [],
      savedItems: Array.isArray(parsed.savedItems) ? parsed.savedItems : [],
    };
  } catch {
    return INITIAL_STORE_STATE;
  }
}

export function saveStoreState(state: HelperStoreState): boolean {
  if (typeof window === 'undefined') return false;
  try {
    // Strip oversized image preview data URLs before persisting to stay comfortably inside quota.
    const compact: HelperStoreState = {
      ...state,
      conversations: state.conversations.map((c) => ({
        ...c,
        messages: c.messages.map((m) => ({
          ...m,
          attachments: m.attachments?.map((a) => ({
            ...a,
            previewDataUrl:
              a.previewDataUrl && a.previewDataUrl.length < 180_000 ? a.previewDataUrl : undefined,
            extractedText: a.extractedText ? a.extractedText.slice(0, 12_000) : undefined,
          })),
        })),
      })),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
    return true;
  } catch {
    return false;
  }
}

export function exportStoreAsJson(state: HelperStoreState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `helper-study-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
