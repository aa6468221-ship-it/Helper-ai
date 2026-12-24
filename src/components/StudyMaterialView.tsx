import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Loader2,
  Printer,
  RotateCcw,
  RotateCw,
  Shuffle,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { StudentProfile, StudyMaterialItem, StudyMaterialType } from '../types';
import {
  ACADEMIC_LEVELS,
  ALL_SUBJECTS,
  LANGUAGES,
  STUDY_MATERIAL_TYPES,
} from '../data/catalog';
import { processUploadedFile } from '../utils/fileReader';
import { exportStudyMaterialPdf } from '../utils/pdfExport';
import { MarkdownRenderer } from './MarkdownRenderer';

interface StudyMaterialViewProps {
  profile: StudentProfile;
  items: StudyMaterialItem[];
  savedRefIds?: Set<string>;
  onCreated: (item: StudyMaterialItem) => void;
  onDelete: (id: string) => void;
  onSaveItem: (item: StudyMaterialItem) => void;
}

export function StudyMaterialView({
  profile,
  items,
  savedRefIds,
  onCreated,
  onDelete,
  onSaveItem,
}: StudyMaterialViewProps) {
  const [materialType, setMaterialType] = useState<StudyMaterialType>('Chapter Summary');
  const [subject, setSubject] = useState(profile.subjects[0] || 'Biology');
  const [academicLevel, setAcademicLevel] = useState(profile.academicLevel || ACADEMIC_LEVELS[3]);
  const [topic, setTopic] = useState('');
  const [language, setLanguage] = useState(profile.preferredLanguage || 'English');
  const [sourceName, setSourceName] = useState('');
  const [sourceContext, setSourceContext] = useState('');
  const [sourcePdfBase64, setSourcePdfBase64] = useState('');

  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState('');
  const [activeItem, setActiveItem] = useState<StudyMaterialItem | null>(items[0] ?? null);
  const [cardOrder, setCardOrder] = useState<number[]>([]);
  const [cardIndex, setCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Keep activeItem in sync when library is cleared or modified externally
  useEffect(() => {
    if (items.length === 0) {
      setActiveItem(null);
      return;
    }
    if (!activeItem || !items.some((i) => i.id === activeItem.id)) {
      setActiveItem(items[0]);
      setCardIndex(0);
      setIsFlipped(false);
      setCardOrder([]);
    }
  }, [items, activeItem]);

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      const processed = await processUploadedFile(file);
      if (processed.kind === 'pdf' && processed.base64) {
        setSourceName(processed.name);
        setSourcePdfBase64(processed.base64);
        setSourceContext('');
      } else if (processed.extractedText) {
        setSourceName(processed.name);
        setSourceContext(processed.extractedText.slice(0, 16_000));
        setSourcePdfBase64('');
      } else {
        setError('Please upload a PDF, Word (.docx), PowerPoint (.pptx), or text file (.txt, .md).');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process file.');
    }
  };

  const handleGenerate = async () => {
    if (!subject.trim() || !topic.trim()) {
      setError('Please enter both a subject and a topic or chapter name.');
      return;
    }
    setError('');
    setIsGenerating(true);

    try {
      const resp = await fetch('/api/study-material/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: materialType,
          subject: subject.trim(),
          academicLevel,
          topic: topic.trim(),
          language,
          sourceContext: sourceContext || undefined,
          sourcePdfBase64: sourcePdfBase64 || undefined,
          sourceFileName: sourceName || undefined,
          model: profile.preferredModel,
        }),
      });
      const rawText = await resp.text();
      let data: { item?: StudyMaterialItem; error?: string } = {};
      try {
        data = JSON.parse(rawText) as { item?: StudyMaterialItem; error?: string };
      } catch {
        throw new Error(`Unexpected server response (HTTP ${resp.status}). Please try again.`);
      }
      if (!resp.ok || !data.item) {
        throw new Error(data.error || 'Could not generate study material.');
      }
      onCreated(data.item);
      setActiveItem(data.item);
      setCardOrder([]);
      setCardIndex(0);
      setIsFlipped(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation failed.');
    } finally {
      setIsGenerating(false);
    }
  };

  const flashcards = activeItem?.flashcards ?? [];
  const effectiveOrder =
    cardOrder.length === flashcards.length ? cardOrder : flashcards.map((_, i) => i);
  const currentCard = flashcards[effectiveOrder[cardIndex] ?? 0];
  const isActiveSaved = Boolean(activeItem && savedRefIds?.has(activeItem.id));

  const handleShuffleCards = () => {
    if (flashcards.length <= 1) return;
    const indices = flashcards.map((_, i) => i);
    for (let i = indices.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    setCardOrder(indices);
    setCardIndex(0);
    setIsFlipped(false);
  };

  return (
    <div className="h-full overflow-y-auto custom-scrollbar">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 space-y-8">
        <div className="no-print">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Study Material Generator
          </h1>
          <p className="mt-1.5 text-[14.5px] text-slate-600 dark:text-slate-300">
            Create chapter summaries, formula sheets, glossaries, mind maps, interactive flashcards, and printable PDF study guides.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-8 xl:grid-cols-12 items-start">
          {/* Controls */}
          <section className="no-print xl:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#151821] p-5 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Create Material
            </h2>

            <div className="space-y-3">
              <div>
                <label htmlFor="sm-type" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Material type
                </label>
                <select
                  id="sm-type"
                  value={materialType}
                  onChange={(e) => setMaterialType(e.target.value as StudyMaterialType)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#10131A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                >
                  {STUDY_MATERIAL_TYPES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="sm-subject" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Subject
                </label>
                <input
                  id="sm-subject"
                  list="sm-subjects-list"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#10131A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                />
                <datalist id="sm-subjects-list">
                  {ALL_SUBJECTS.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>

              <div>
                <label htmlFor="sm-topic" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Topic or chapter
                </label>
                <input
                  id="sm-topic"
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !isGenerating) {
                      e.preventDefault();
                      void handleGenerate();
                    }
                  }}
                  placeholder="e.g., Thermodynamics & Entropy"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#10131A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="space-y-3">
                <div>
                  <label htmlFor="sm-level" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Level
                  </label>
                  <select
                    id="sm-level"
                    value={academicLevel}
                    onChange={(e) => setAcademicLevel(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#10131A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                  >
                    {ACADEMIC_LEVELS.map((l) => (
                      <option key={l} value={l}>{l}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="sm-lang" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Language
                  </label>
                  <select
                    id="sm-lang"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#10131A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                  >
                    {LANGUAGES.map((l) => (
                      <option key={l} value={l}>{l}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Reference notes (optional)
                </span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx,.pptx,.txt,.md"
                  className="hidden"
                  onChange={handleUpload}
                />
                {sourceName ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#10131A] px-3 py-2 text-xs">
                    <span className="flex items-center gap-2 truncate text-slate-700 dark:text-slate-200">
                      <FileText className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
                      <span className="truncate">{sourceName}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSourceName('');
                        setSourceContext('');
                        setSourcePdfBase64('');
                      }}
                      aria-label="Remove uploaded notes"
                      className="text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-blue-600 hover:text-blue-700 transition-colors cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Attach notes (.pdf, .docx, .pptx, .txt)</span>
                  </button>
                )}
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleGenerate}
              disabled={isGenerating}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Generating...</span>
                </>
              ) : (
                <span>Generate Study Material</span>
              )}
            </button>

            {items.length > 0 && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Generated Library ({items.length})
                </h3>
                <div className="space-y-1.5 max-h-60 overflow-y-auto custom-scrollbar pr-1">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                        activeItem?.id === item.id
                          ? 'border-blue-600 bg-white dark:bg-[#10131A]'
                          : 'border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-[#10131A]/60'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveItem(item);
                          setCardOrder([]);
                          setCardIndex(0);
                          setIsFlipped(false);
                        }}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">{item.title}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {item.subject} · {item.type}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = items.find((i) => i.id !== item.id) ?? null;
                          onDelete(item.id);
                          if (activeItem?.id === item.id) {
                            setActiveItem(next);
                            setCardOrder([]);
                            setCardIndex(0);
                            setIsFlipped(false);
                          }
                        }}
                        aria-label={`Delete ${item.title}`}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Viewer */}
          <section className="xl:col-span-8">
            {activeItem ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] overflow-hidden">
                <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#181C26] px-5 py-3.5">
                  <div className="min-w-0">
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
                      {activeItem.title}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {activeItem.subject} · {activeItem.academicLevel} · {activeItem.language}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSaveItem(activeItem)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                        isActiveSaved
                          ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {isActiveSaved ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                      <span>{isActiveSaved ? 'Saved' : 'Save'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => exportStudyMaterialPdf(activeItem)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      aria-label="Print study material"
                    >
                      <Printer className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {flashcards.length > 0 && currentCard ? (
                  <div className="p-6 sm:p-10 flex flex-col items-center space-y-5">
                    <div className="w-full max-w-xl space-y-2">
                      <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>Card {cardIndex + 1} of {flashcards.length}</span>
                        <span>Click card to flip</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-blue-600 transition-all duration-300"
                          style={{ width: `${Math.round(((cardIndex + 1) / flashcards.length) * 100)}%` }}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsFlipped((f) => !f)}
                      className="w-full max-w-xl min-h-[240px] rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#191D28] p-8 text-center flex flex-col items-center justify-center gap-3 shadow-xs hover:border-blue-600/60 transition-colors cursor-pointer"
                    >
                      <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                        {isFlipped ? 'Answer' : 'Question / Term'}
                      </span>
                      <div className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-white leading-snug max-w-full">
                        <MarkdownRenderer
                          content={isFlipped ? currentCard.back : currentCard.front}
                          className="[&>p]:m-0"
                        />
                      </div>
                      {!isFlipped && currentCard.hint && (
                        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                          Hint: {currentCard.hint}
                        </p>
                      )}
                      <span className="mt-3 inline-flex items-center gap-1 text-xs text-slate-400">
                        <RotateCw className="w-3.5 h-3.5" />
                        <span>Tap to flip</span>
                      </span>
                    </button>

                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setCardIndex((i) => Math.max(0, i - 1));
                          setIsFlipped(false);
                        }}
                        disabled={cardIndex === 0}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span>Previous</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleShuffleCards}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Shuffle className="w-3.5 h-3.5" />
                        <span>Shuffle</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCardOrder([]);
                          setCardIndex(0);
                          setIsFlipped(false);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restart</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCardIndex((i) => Math.min(flashcards.length - 1, i + 1));
                          setIsFlipped(false);
                        }}
                        disabled={cardIndex >= flashcards.length - 1}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-slate-100 px-3.5 py-2 text-xs font-medium text-white dark:text-slate-900 disabled:opacity-40 cursor-pointer"
                      >
                        <span>Next</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-6 sm:p-8">
                    <MarkdownRenderer content={activeItem.content} />
                  </div>
                )}
              </div>
            ) : (
              <div className="flex min-h-[380px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 px-6 py-12 text-center">
                <BookOpen className="w-9 h-9 text-slate-400 mb-3" />
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Ready to build study guides
                </h3>
                <p className="mt-1.5 max-w-sm text-sm text-slate-500 dark:text-slate-400">
                  Pick a material type, subject, and chapter on the left to generate crisp notes, formula sheets, or interactive flashcards.
                </p>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
