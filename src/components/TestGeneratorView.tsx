import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  ClipboardCheck,
  Download,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Loader2,
  Printer,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  DifficultyLevel,
  ExamType,
  QuestionFormat,
  StudentProfile,
  TestConfig,
  TestPaper,
} from '../types';
import {
  ACADEMIC_LEVELS,
  ALL_SUBJECTS,
  BOARD_SUGGESTIONS,
  DIFFICULTY_LEVELS,
  EXAM_TYPES,
  LANGUAGES,
  QUESTION_FORMATS,
} from '../data/catalog';
import { processUploadedFile } from '../utils/fileReader';
import { exportAnswerKeyPdf, exportQuestionPaperPdf } from '../utils/pdfExport';
import { MarkdownRenderer } from './MarkdownRenderer';

interface TestGeneratorViewProps {
  profile: StudentProfile;
  papers: TestPaper[];
  prefillWeakTopic?: { subject: string; chapters: string } | null;
  onClearPrefill?: () => void;
  onPaperCreated: (paper: TestPaper) => void;
  onDeletePaper: (paperId: string) => void;
  onStartExam: (paper: TestPaper) => void;
}

export function TestGeneratorView({
  profile,
  papers,
  prefillWeakTopic,
  onClearPrefill,
  onPaperCreated,
  onDeletePaper,
  onStartExam,
}: TestGeneratorViewProps) {
  const [title, setTitle] = useState('');
  const [academicLevel, setAcademicLevel] = useState(profile.academicLevel || ACADEMIC_LEVELS[3]);
  const [boardOrUniversity, setBoardOrUniversity] = useState(profile.boardOrUniversity || 'General / International');
  const [subject, setSubject] = useState(profile.subjects[0] || 'Physics');
  const [chapters, setChapters] = useState('');
  const [syllabusScope, setSyllabusScope] = useState<'complete' | 'selected'>('selected');
  const [examType, setExamType] = useState<ExamType>('Chapter-Wise Test');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('Medium');
  const [totalMarks, setTotalMarks] = useState(30);
  const [numQuestions, setNumQuestions] = useState(8);
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [language, setLanguage] = useState(profile.preferredLanguage || 'English');
  const [selectedFormats, setSelectedFormats] = useState<QuestionFormat[]>([
    'MCQ',
    'Short Answer',
    'Long Answer',
  ]);
  const [sourceFileName, setSourceFileName] = useState('');
  const [sourceContext, setSourceContext] = useState('');
  const [sourcePdfBase64, setSourcePdfBase64] = useState('');

  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState('');
  const [previewPaper, setPreviewPaper] = useState<TestPaper | null>(papers[0] ?? null);
  const [showAnswerKey, setShowAnswerKey] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync previewPaper if papers list is cleared or modified externally
  useEffect(() => {
    if (papers.length === 0) {
      setPreviewPaper(null);
      return;
    }
    if (!previewPaper || !papers.some((p) => p.id === previewPaper.id)) {
      setPreviewPaper(papers[0]);
      setShowAnswerKey(false);
    }
  }, [papers, previewPaper]);

  useEffect(() => {
    if (prefillWeakTopic) {
      setSubject(prefillWeakTopic.subject);
      setChapters(prefillWeakTopic.chapters);
      setSyllabusScope('selected');
      setExamType('Chapter-Wise Test');
      setTitle(`${prefillWeakTopic.subject} — Targeted Practice (${prefillWeakTopic.chapters})`);
      onClearPrefill?.();
    }
  }, [prefillWeakTopic, onClearPrefill]);

  const toggleFormat = (fmt: QuestionFormat) => {
    setSelectedFormats((prev) => {
      if (prev.includes(fmt)) {
        return prev.length === 1 ? prev : prev.filter((f) => f !== fmt);
      }
      return [...prev, fmt];
    });
  };

  const handleUploadContext = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      const processed = await processUploadedFile(file);
      if (processed.kind === 'pdf' && processed.base64) {
        setSourceFileName(processed.name);
        setSourcePdfBase64(processed.base64);
        setSourceContext('');
      } else if (processed.extractedText) {
        setSourceFileName(processed.name);
        setSourceContext(processed.extractedText.slice(0, 18_000));
        setSourcePdfBase64('');
      } else {
        setError('Please upload a PDF, Word (.docx), PowerPoint (.pptx), or text file (.txt, .md).');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read source file.');
    }
  };

  const handleGenerate = async () => {
    if (!subject.trim()) {
      setError('Please enter or select a subject.');
      return;
    }
    const clampedQuestions = Math.max(3, Math.min(40, Math.round(Number(numQuestions) || 8)));
    const clampedMarks = Math.max(5, Math.min(200, Math.round(Number(totalMarks) || 30)));
    if (clampedMarks < clampedQuestions) {
      setError(
        `Total marks (${clampedMarks}) must be at least ${clampedQuestions} so every question is worth at least 1 mark.`
      );
      return;
    }
    setError('');
    setIsGenerating(true);
    setShowAnswerKey(false);

    const payload: TestConfig & { model: string; sourcePdfBase64?: string; sourceFileName?: string } = {
      title: title.trim() || undefined,
      academicLevel,
      boardOrUniversity,
      subject: subject.trim(),
      chapters: syllabusScope === 'complete' ? 'Complete Syllabus' : chapters.trim(),
      totalMarks: clampedMarks,
      numQuestions: clampedQuestions,
      durationMinutes: Math.max(5, Math.min(240, Math.round(Number(durationMinutes) || 30))),
      difficulty,
      questionFormats: selectedFormats,
      syllabusScope,
      examType,
      language,
      sourceContext: sourceContext || undefined,
      sourcePdfBase64: sourcePdfBase64 || undefined,
      sourceFileName: sourceFileName || undefined,
      model: profile.preferredModel,
    };

    try {
      const resp = await fetch('/api/tests/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const rawText = await resp.text();
      let data: { paper?: TestPaper; error?: string } = {};
      try {
        data = JSON.parse(rawText) as { paper?: TestPaper; error?: string };
      } catch {
        throw new Error(`Unexpected server response (HTTP ${resp.status}). Please try again.`);
      }
      if (!resp.ok || !data.paper) {
        throw new Error(data.error || 'Failed to generate examination paper.');
      }
      onPaperCreated(data.paper);
      setPreviewPaper(data.paper);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate test paper.');
    } finally {
      setIsGenerating(false);
    }
  };

  const groupedSections = previewPaper
    ? previewPaper.questions.reduce<Array<{ section: string; items: typeof previewPaper.questions }>>(
        (acc, q) => {
          const last = acc[acc.length - 1];
          if (last && last.section === q.section) {
            last.items.push(q);
          } else {
            acc.push({ section: q.section, items: [q] });
          }
          return acc;
        },
        []
      )
    : [];

  return (
    <div className="h-full overflow-y-auto custom-scrollbar">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 space-y-8">
        <div className="no-print">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Test Paper Generator
          </h1>
          <p className="mt-1.5 text-[14.5px] text-slate-600 dark:text-slate-300">
            Generate structured examination papers with verified mark allocation, rubrics, separate PDF exports, and interactive exam attempts.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
          {/* Configuration Form */}
          <section className="no-print xl:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#151821] p-4 sm:p-5 space-y-3">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Paper Specifications
            </h2>

            <div className="space-y-2.5">
              <div>
                <label htmlFor="tg-title" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Examination title (optional)
                </label>
                <input
                  id="tg-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Midterm Physics Assessment"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#10131A] px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="tg-subject" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Subject
                  </label>
                  <input
                    id="tg-subject"
                    list="helper-subjects"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#10131A] px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                  />
                  <datalist id="helper-subjects">
                    {ALL_SUBJECTS.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label htmlFor="tg-examtype" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Examination format
                  </label>
                  <select
                    id="tg-examtype"
                    value={examType}
                    onChange={(e) => setExamType(e.target.value as ExamType)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#10131A] px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                  >
                    {EXAM_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-7">
                  <label htmlFor="tg-level" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Class / Academic level
                  </label>
                  <select
                    id="tg-level"
                    value={academicLevel}
                    onChange={(e) => setAcademicLevel(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#10131A] px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                  >
                    {ACADEMIC_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>{lvl}</option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-5">
                  <label htmlFor="tg-board" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Board / University
                  </label>
                  <input
                    id="tg-board"
                    list="helper-boards"
                    value={boardOrUniversity}
                    onChange={(e) => setBoardOrUniversity(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#10131A] px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                  />
                  <datalist id="helper-boards">
                    {BOARD_SUGGESTIONS.map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                </div>
              </div>

              {/* Syllabus scope */}
              <div>
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Syllabus coverage
                </span>
                <div className="inline-flex rounded-lg bg-slate-200/70 dark:bg-slate-800/80 p-1">
                  <button
                    type="button"
                    onClick={() => setSyllabusScope('selected')}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      syllabusScope === 'selected'
                        ? 'bg-white dark:bg-[#111318] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Selected Chapters
                  </button>
                  <button
                    type="button"
                    onClick={() => setSyllabusScope('complete')}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      syllabusScope === 'complete'
                        ? 'bg-white dark:bg-[#111318] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Complete Syllabus
                  </button>
                </div>
              </div>

              {syllabusScope === 'selected' && (
                <div>
                  <label htmlFor="tg-chapters" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Chapters or topics
                  </label>
                  <input
                    id="tg-chapters"
                    type="text"
                    value={chapters}
                    onChange={(e) => setChapters(e.target.value)}
                    placeholder="e.g., Laws of Motion, Work & Energy"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#10131A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              )}

              {/* Marks, Questions, Duration */}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="tg-marks" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Total marks
                  </label>
                  <input
                    id="tg-marks"
                    type="number"
                    min={5}
                    max={200}
                    value={totalMarks}
                    onChange={(e) => setTotalMarks(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#10131A] px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="tg-count" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Questions
                  </label>
                  <input
                    id="tg-count"
                    type="number"
                    min={3}
                    max={40}
                    value={numQuestions}
                    onChange={(e) => setNumQuestions(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#10131A] px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="tg-duration" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Minutes
                  </label>
                  <input
                    id="tg-duration"
                    type="number"
                    min={5}
                    max={240}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#10131A] px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="tg-difficulty" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Difficulty level
                  </label>
                  <select
                    id="tg-difficulty"
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#10131A] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                  >
                    {DIFFICULTY_LEVELS.map((d) => (
                      <option key={d.value} value={d.value}>{d.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="tg-language" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Paper language
                  </label>
                  <select
                    id="tg-language"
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

              {/* Question formats */}
              <div>
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Question formats ({selectedFormats.length} selected)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {QUESTION_FORMATS.map((fmt) => {
                    const active = selectedFormats.includes(fmt);
                    return (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => toggleFormat(fmt)}
                        aria-pressed={active}
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'border-blue-700 bg-blue-700 text-white'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#10131A] text-slate-600 dark:text-slate-300 hover:border-slate-400'
                        }`}
                      >
                        {fmt}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional source file upload */}
              <div>
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Source study material (optional)
                </span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx,.pptx,.txt,.md,.csv"
                  className="hidden"
                  onChange={handleUploadContext}
                />
                {sourceFileName ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#10131A] px-3 py-2 text-xs">
                    <span className="flex items-center gap-2 truncate text-slate-700 dark:text-slate-200">
                      <FileText className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
                      <span className="truncate">{sourceFileName}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSourceFileName('');
                        setSourceContext('');
                        setSourcePdfBase64('');
                      }}
                      aria-label="Remove source file"
                      className="text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 px-3 py-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-blue-600 hover:text-blue-700 dark:hover:text-blue-400 transition-colors cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload notes (.pdf, .docx, .pptx, .txt, .md)</span>
                  </button>
                )}
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3 py-2.5 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleGenerate}
              disabled={isGenerating}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Generating Examination Paper...</span>
                </>
              ) : (
                <span>Generate Test Paper</span>
              )}
            </button>

            {/* Saved Generated Papers List */}
            {papers.length > 0 && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Generated Papers ({papers.length})
                </h3>
                <div className="space-y-1.5 max-h-60 overflow-y-auto custom-scrollbar pr-1">
                  {papers.map((p) => (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs transition-colors ${
                        previewPaper?.id === p.id
                          ? 'border-blue-600 bg-white dark:bg-[#10131A]'
                          : 'border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-[#10131A]/60 hover:bg-white dark:hover:bg-[#10131A]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewPaper(p);
                          setShowAnswerKey(false);
                        }}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">{p.title}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                          {p.subject} · {p.totalMarks} marks · {p.durationMinutes} min · {p.difficulty}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = papers.find((item) => item.id !== p.id) ?? null;
                          onDeletePaper(p.id);
                          if (previewPaper?.id === p.id) {
                            setPreviewPaper(next);
                            setShowAnswerKey(false);
                          }
                        }}
                        aria-label={`Delete paper ${p.title}`}
                        className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Paper Preview Surface */}
          <section className="xl:col-span-7">
            {previewPaper ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] overflow-hidden">
                {/* Preview Action Bar */}
                <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-5 py-3.5 bg-slate-50/70 dark:bg-[#181C26]">
                  <button
                    type="button"
                    onClick={() => onStartExam(previewPaper)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" />
                    <span>Attempt in Exam Mode</span>
                  </button>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowAnswerKey((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {showAnswerKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{showAnswerKey ? 'Hide Key' : 'Show Answer Key'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => exportQuestionPaperPdf(previewPaper)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Paper PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => exportAnswerKeyPdf(previewPaper)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Key PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                      aria-label="Print test paper"
                    >
                      <Printer className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Printable Examination Sheet */}
                <div className="p-6 sm:p-8 space-y-6">
                  <div className="text-center border-b border-slate-200 dark:border-slate-800 pb-5">
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                      {previewPaper.title}
                    </h2>
                    <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                      {previewPaper.subject} · {previewPaper.academicLevel} · {previewPaper.boardOrUniversity}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center justify-center gap-x-6 gap-y-1 text-xs font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                      <span>Time: {previewPaper.durationMinutes} Minutes</span>
                      <span>Maximum Marks: {previewPaper.totalMarks}</span>
                      <span>Difficulty: {previewPaper.difficulty}</span>
                    </div>
                  </div>

                  {previewPaper.generalInstructions.length > 0 && (
                    <div className="text-sm text-slate-700 dark:text-slate-300">
                      <h3 className="font-semibold text-slate-900 dark:text-white mb-1.5">
                        General Instructions
                      </h3>
                      <ol className="list-decimal pl-5 space-y-1 text-[13.5px]">
                        {previewPaper.generalInstructions.map((inst, i) => (
                          <li key={i}>{inst}</li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {groupedSections.map((group) => (
                    <div key={group.section} className="space-y-4">
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-800 pb-1.5">
                        {group.section}
                      </h3>
                      {group.items.map((q) => (
                        <div key={q.id} className="space-y-2 pb-3 border-b border-slate-100 dark:border-slate-800/70 last:border-0">
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1 text-[14.5px] text-slate-900 dark:text-slate-100">
                              <span className="font-semibold mr-2 tabular-nums">Q{q.number}.</span>
                              <MarkdownRenderer content={q.prompt} className="inline [&>p]:inline" />
                            </div>
                            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0 tabular-nums">
                              [{q.marks} {q.marks === 1 ? 'mark' : 'marks'}]
                            </span>
                          </div>
                          <p className="text-[12px] text-slate-500 dark:text-slate-400">
                            {q.format} · {q.topic} · {q.difficulty}
                          </p>
                          {q.options && q.options.length > 0 && (
                            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pl-6 text-[13.5px] text-slate-700 dark:text-slate-300">
                              {q.options.map((opt, oi) => (
                                <li key={oi}>
                                  <MarkdownRenderer content={opt} className="inline [&>p]:inline" />
                                </li>
                              ))}
                            </ul>
                          )}
                          {q.diagramHint && (
                            <p className="pl-6 text-xs italic text-slate-500 dark:text-slate-400">
                              Diagram instruction: {q.diagramHint}
                            </p>
                          )}
                          {showAnswerKey && (
                            <div className="mt-2 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25 p-3 text-xs space-y-1 text-slate-800 dark:text-slate-200">
                              <div>
                                <span className="font-semibold text-emerald-800 dark:text-emerald-300">Answer: </span>
                                <MarkdownRenderer content={q.correctAnswer} className="inline [&>p]:inline" />
                              </div>
                              {q.markingScheme && (
                                <div>
                                  <span className="font-semibold">Marking Scheme: </span>
                                  <MarkdownRenderer content={q.markingScheme} className="inline [&>p]:inline" />
                                </div>
                              )}
                              {q.explanation && (
                                <div>
                                  <span className="font-semibold">Explanation: </span>
                                  <MarkdownRenderer content={q.explanation} className="inline [&>p]:inline" />
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex min-h-[380px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 px-6 py-12 text-center">
                <FileText className="w-9 h-9 text-slate-400 mb-3" />
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  No test paper selected
                </h3>
                <p className="mt-1.5 max-w-sm text-sm text-slate-500 dark:text-slate-400">
                  Configure your subject, difficulty, marks, and question formats on the left, then click Generate Test Paper.
                </p>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
