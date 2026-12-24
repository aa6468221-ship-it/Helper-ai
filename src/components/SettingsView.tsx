import { useState } from 'react';
import { Check, Download, Moon, Sun, Trash2 } from 'lucide-react';
import type {
  AIModelId,
  ExplanationStyle,
  ReasoningLevel,
  StudentProfile,
  ThemeMode,
} from '../types';
import {
  ACADEMIC_LEVELS,
  BOARD_SUGGESTIONS,
  EXPLANATION_STYLES,
  LANGUAGES,
  SUBJECT_CATALOG,
} from '../data/catalog';

interface SettingsViewProps {
  profile: StudentProfile;
  theme: ThemeMode;
  onUpdateProfile: (next: StudentProfile) => void;
  onToggleTheme: () => void;
  onExportBackup: () => void;
  onClearAllData: () => void;
}

export function SettingsView({
  profile,
  theme,
  onUpdateProfile,
  onToggleTheme,
  onExportBackup,
  onClearAllData,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<StudentProfile>(profile);
  const [savedToast, setSavedToast] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const toggleSubject = (subj: string) => {
    setDraft((prev) => {
      const exists = prev.subjects.includes(subj);
      return {
        ...prev,
        subjects: exists
          ? prev.subjects.filter((s) => s !== subj)
          : [...prev.subjects, subj],
      };
    });
  };

  const handleSave = () => {
    onUpdateProfile(draft);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2000);
  };

  return (
    <div className="h-full overflow-y-auto custom-scrollbar">
      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8 space-y-8 pb-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Settings &amp; Student Profile
            </h1>
            <p className="mt-1.5 text-[14.5px] text-slate-600 dark:text-slate-300">
              Personalize how HELPER explains concepts, sets test papers, and manages your local study records.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 whitespace-nowrap cursor-pointer"
          >
            {savedToast ? <Check className="w-4 h-4" /> : null}
            <span>{savedToast ? 'Preferences Saved' : 'Save Changes'}</span>
          </button>
        </div>

        {/* Academic Profile */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] p-6 space-y-5">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Student Profile
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="st-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Name (optional)
              </label>
              <input
                id="st-name"
                type="text"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="e.g., Alex"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#10131A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="st-level" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Academic level
              </label>
              <select
                id="st-level"
                value={draft.academicLevel}
                onChange={(e) => setDraft({ ...draft, academicLevel: e.target.value })}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#10131A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
              >
                {ACADEMIC_LEVELS.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="st-board" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Education board / university
              </label>
              <input
                id="st-board"
                list="st-board-list"
                value={draft.boardOrUniversity}
                onChange={(e) => setDraft({ ...draft, boardOrUniversity: e.target.value })}
                placeholder="e.g., IB, Cambridge, University Syllabus"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#10131A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
              />
              <datalist id="st-board-list">
                {BOARD_SUGGESTIONS.map((b) => (
                  <option key={b} value={b} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="st-lang" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Preferred language
              </label>
              <select
                id="st-lang"
                value={draft.preferredLanguage}
                onChange={(e) => setDraft({ ...draft, preferredLanguage: e.target.value })}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#10131A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
              >
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="st-style" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Learning preference
              </label>
              <input
                id="st-style"
                type="text"
                value={draft.learningStyle}
                onChange={(e) => setDraft({ ...draft, learningStyle: e.target.value })}
                placeholder="e.g., Visual analogies and worked problems"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#10131A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="st-goals" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Examination goals
              </label>
              <input
                id="st-goals"
                type="text"
                value={draft.examGoals}
                onChange={(e) => setDraft({ ...draft, examGoals: e.target.value })}
                placeholder="e.g., Score 90%+ in finals, master calculus"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#10131A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Subjects Matrix */}
          <div className="space-y-3 pt-2">
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Active Subjects ({draft.subjects.length} selected)
            </span>
            <div className="space-y-3">
              {SUBJECT_CATALOG.map((cat) => (
                <div key={cat.category} className="space-y-1.5">
                  <p className="text-[11.5px] font-semibold text-slate-500 dark:text-slate-400">
                    {cat.category}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {cat.subjects.map((subj) => {
                      const active = draft.subjects.includes(subj);
                      return (
                        <button
                          key={subj}
                          type="button"
                          onClick={() => toggleSubject(subj)}
                          aria-pressed={active}
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'border-blue-700 bg-blue-700 text-white'
                              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400'
                          }`}
                        >
                          {subj}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Tutor & Model Preferences */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Tutor &amp; Appearance
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="st-exp" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Default explanation style
              </label>
              <select
                id="st-exp"
                value={draft.defaultExplanationStyle}
                onChange={(e) =>
                  setDraft({ ...draft, defaultExplanationStyle: e.target.value as ExplanationStyle })
                }
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#10131A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
              >
                {EXPLANATION_STYLES.map((st) => (
                  <option key={st.value} value={st.value}>{st.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="st-model" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                AI response mode
              </label>
              <select
                id="st-model"
                value={draft.preferredModel}
                onChange={(e) => setDraft({ ...draft, preferredModel: e.target.value as AIModelId })}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#10131A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
              >
                <option value="gemini-helium">Balanced Tutor (Recommended)</option>
                <option value="gemini-3.5-flash-lite">Fast Concise Mode</option>
              </select>
            </div>

            <div>
              <label htmlFor="st-reason" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Reasoning depth
              </label>
              <select
                id="st-reason"
                value={draft.reasoningLevel}
                onChange={(e) =>
                  setDraft({ ...draft, reasoningLevel: e.target.value as ReasoningLevel })
                }
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#10131A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
              >
                <option value="minimal">Fast (Instant)</option>
                <option value="low">Low (Quick)</option>
                <option value="medium">Balanced</option>
                <option value="high">Deep (Slower)</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">Interface theme</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Switch between light and dark reading environments.
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
            </button>
          </div>
        </section>

        {/* Privacy & Data Management */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] p-6 space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Privacy &amp; Data Management
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              All conversations, test papers, exam scores, and saved notes are stored locally in your browser. Export a backup anytime or reset your workspace.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onExportBackup}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Study Backup (JSON)</span>
            </button>

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900/70 px-3.5 py-2 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear All Local Data</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-red-700 dark:text-red-400">
                  Erase all chats, papers, and results?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClearAllData();
                    setConfirmReset(false);
                  }}
                  className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
