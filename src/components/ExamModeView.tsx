import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Flag,
  Loader2,
  MinusCircle,
  Play,
  RotateCcw,
  Target,
  XCircle,
} from 'lucide-react';
import type { ActiveExamDraft, ExamResult, StudentProfile, TestPaper } from '../types';
import { formatTimer, isObjectiveFormat } from '../utils/examMath';
import { exportPerformanceReportPdf } from '../utils/pdfExport';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ExamModeViewProps {
  profile: StudentProfile;
  papers: TestPaper[];
  selectedPaper: TestPaper | null;
  activeDraft: ActiveExamDraft | null;
  latestResult: ExamResult | null;
  onSelectPaper: (paper: TestPaper) => void;
  onSaveDraft: (draft: ActiveExamDraft | null) => void;
  onExamCompleted: (result: ExamResult) => void;
  onNavigateTestGenerator: () => void;
  onPracticeWeakTopics: (subject: string, topics: string[]) => void;
  onClearResult?: () => void;
}

export function ExamModeView({
  profile,
  papers,
  selectedPaper,
  activeDraft,
  latestResult,
  onSelectPaper,
  onSaveDraft,
  onExamCompleted,
  onNavigateTestGenerator,
  onPracticeWeakTopics,
  onClearResult,
}: ExamModeViewProps) {
  const [phase, setPhase] = useState<'lobby' | 'taking' | 'result'>(
    latestResult
      ? 'result'
      : activeDraft && selectedPaper?.id === activeDraft.paperId
      ? 'taking'
      : 'lobby'
  );

  const [answers, setAnswers] = useState<Record<string, string>>(activeDraft?.answers ?? {});
  const [marked, setMarked] = useState<string[]>(activeDraft?.markedForReview ?? []);
  const [currentIndex, setCurrentIndex] = useState(activeDraft?.currentIndex ?? 0);
  const [remainingSeconds, setRemainingSeconds] = useState(
    activeDraft?.remainingSeconds ?? (selectedPaper ? selectedPaper.durationMinutes * 60 : 1800)
  );
  const [startedAt, setStartedAt] = useState(activeDraft?.startedAt ?? new Date().toISOString());
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [revealKeyConfirmed, setRevealKeyConfirmed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [resultToDisplay, setResultToDisplay] = useState<ExamResult | null>(latestResult);
  const [timeExpiredNotice, setTimeExpiredNotice] = useState(false);

  const saveTimerRef = useRef<number | null>(null);
  const autoSubmittedRef = useRef(false);
  const remainingRef = useRef(remainingSeconds);
  remainingRef.current = remainingSeconds;

  // Always show an explicitly requested report from PerformanceView
  useEffect(() => {
    if (latestResult) {
      setResultToDisplay(latestResult);
      setPhase('result');
    }
  }, [latestResult]);

  // Sync draft when switching papers from outside (only if not explicitly viewing a result)
  useEffect(() => {
    if (latestResult) return;
    if (!selectedPaper) {
      setPhase('lobby');
      return;
    }
    if (activeDraft && activeDraft.paperId === selectedPaper.id) {
      setAnswers(activeDraft.answers);
      setMarked(activeDraft.markedForReview);
      setCurrentIndex(
        Math.min(Math.max(0, activeDraft.currentIndex), Math.max(0, selectedPaper.questions.length - 1))
      );
      setRemainingSeconds(activeDraft.remainingSeconds);
      setStartedAt(activeDraft.startedAt);
      setPhase('taking');
    } else if (phase === 'taking' && activeDraft?.paperId !== selectedPaper.id) {
      setPhase('lobby');
    }
  }, [selectedPaper?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Reset answer key reveal whenever moving to a different question
  useEffect(() => {
    setRevealKeyConfirmed(false);
  }, [currentIndex]);

  // Countdown timer while taking exam
  useEffect(() => {
    if (phase !== 'taking') return;
    const interval = window.setInterval(() => {
      setRemainingSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [phase]);

  // Immediate debounced save on answer/mark/navigation changes (not every timer tick)
  useEffect(() => {
    if (phase !== 'taking' || !selectedPaper) return;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      onSaveDraft({
        paperId: selectedPaper.id,
        answers,
        markedForReview: marked,
        currentIndex,
        remainingSeconds: remainingRef.current,
        startedAt,
        updatedAt: new Date().toISOString(),
      });
    }, 350);
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [phase, selectedPaper, answers, marked, currentIndex, startedAt, onSaveDraft]);

  // Periodic timer checkpoint every 5 seconds to keep localStorage lightweight
  useEffect(() => {
    if (phase !== 'taking' || !selectedPaper) return;
    const interval = window.setInterval(() => {
      onSaveDraft({
        paperId: selectedPaper.id,
        answers,
        markedForReview: marked,
        currentIndex,
        remainingSeconds: remainingRef.current,
        startedAt,
        updatedAt: new Date().toISOString(),
      });
    }, 5000);
    return () => window.clearInterval(interval);
  }, [phase, selectedPaper, answers, marked, currentIndex, startedAt, onSaveDraft]);

  const startFreshExam = (paper: TestPaper) => {
    const now = new Date().toISOString();
    autoSubmittedRef.current = false;
    setTimeExpiredNotice(false);
    setResultToDisplay(null);
    onClearResult?.();
    onSelectPaper(paper);
    setAnswers({});
    setMarked([]);
    setCurrentIndex(0);
    setRemainingSeconds(paper.durationMinutes * 60);
    remainingRef.current = paper.durationMinutes * 60;
    setStartedAt(now);
    setRevealKeyConfirmed(false);
    setSubmitError('');
    setConfirmSubmit(false);
    setPhase('taking');
    onSaveDraft({
      paperId: paper.id,
      answers: {},
      markedForReview: [],
      currentIndex: 0,
      remainingSeconds: paper.durationMinutes * 60,
      startedAt: now,
      updatedAt: now,
    });
  };

  const resumeDraftExam = (paper: TestPaper) => {
    if (!activeDraft || activeDraft.paperId !== paper.id) {
      startFreshExam(paper);
      return;
    }
    autoSubmittedRef.current = false;
    setTimeExpiredNotice(false);
    setResultToDisplay(null);
    onClearResult?.();
    onSelectPaper(paper);
    setAnswers(activeDraft.answers);
    setMarked(activeDraft.markedForReview);
    setCurrentIndex(
      Math.min(Math.max(0, activeDraft.currentIndex), Math.max(0, paper.questions.length - 1))
    );
    setRemainingSeconds(activeDraft.remainingSeconds);
    remainingRef.current = activeDraft.remainingSeconds;
    setStartedAt(activeDraft.startedAt);
    setRevealKeyConfirmed(false);
    setSubmitError('');
    setConfirmSubmit(false);
    setPhase('taking');
  };

  const handleToggleMark = (qId: string) => {
    setMarked((prev) => (prev.includes(qId) ? prev.filter((id) => id !== qId) : [...prev, qId]));
  };

  const handleSubmitExam = async () => {
    if (!selectedPaper || isSubmitting) return;
    setConfirmSubmit(false);
    setSubmitError('');
    setIsSubmitting(true);

    const spent = Math.max(1, selectedPaper.durationMinutes * 60 - remainingRef.current);

    try {
      const resp = await fetch('/api/exams/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paper: selectedPaper,
          answers,
          durationSpentSeconds: spent,
          model: profile.preferredModel,
        }),
      });
      const rawText = await resp.text();
      let data: { result?: ExamResult; error?: string } = {};
      try {
        data = JSON.parse(rawText) as { result?: ExamResult; error?: string };
      } catch {
        throw new Error(`Unexpected server response (HTTP ${resp.status}). Please click Submit again.`);
      }
      if (!resp.ok || !data.result) {
        throw new Error(data.error || 'Evaluation failed.');
      }
      setResultToDisplay(data.result);
      onSaveDraft(null);
      onExamCompleted(data.result);
      setPhase('result');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to evaluate exam answers.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Auto-submit once when countdown reaches 00:00
  useEffect(() => {
    if (phase === 'taking' && selectedPaper && remainingSeconds === 0 && !autoSubmittedRef.current) {
      autoSubmittedRef.current = true;
      setTimeExpiredNotice(true);
      void handleSubmitExam();
    }
  }, [phase, selectedPaper, remainingSeconds]); // eslint-disable-line react-hooks/exhaustive-deps

  if (phase === 'result' && resultToDisplay) {
    const r = resultToDisplay;
    return (
      <div className="h-full overflow-y-auto custom-scrollbar">
        <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Examination Report · {r.subject} · {r.difficulty}
              </p>
              <h1 className="font-display mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                {r.paperTitle}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setResultToDisplay(null);
                  onClearResult?.();
                  setPhase('lobby');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
              >
                <span>Back to Exams</span>
              </button>
              <button
                type="button"
                onClick={() => exportPerformanceReportPdf(r)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Report PDF</span>
              </button>
              {r.weakTopics.length > 0 && (
                <button
                  type="button"
                  onClick={() => onPracticeWeakTopics(r.subject, r.weakTopics)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap cursor-pointer"
                >
                  <Target className="w-3.5 h-3.5" />
                  <span>Practice Weak Topics</span>
                </button>
              )}
              {papers.some((p) => p.id === r.paperId) && (
                <button
                  type="button"
                  onClick={() => {
                    const target = papers.find((p) => p.id === r.paperId);
                    if (target) startFreshExam(target);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retake</span>
                </button>
              )}
            </div>
          </div>

          {/* Score KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#151821] p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Marks Obtained</p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {r.totalMarksObtained} / {r.maxMarks}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#151821] p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Percentage</p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums text-blue-700 dark:text-blue-400">
                {r.percentage}%
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#151821] p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Time Taken</p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {formatTimer(r.durationSpentSeconds)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#151821] p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Outcome Counts</p>
              <p className="mt-1.5 text-sm font-medium tabular-nums text-slate-800 dark:text-slate-200">
                {r.correctCount} right · {r.partialCount} partial · {r.incorrectCount} wrong · {r.unansweredCount} blank
              </p>
            </div>
          </div>

          {/* Topic & Difficulty Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] p-5 space-y-3">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Topic-Wise Performance
              </h2>
              <div className="space-y-3">
                {r.topicBreakdown.map((t) => (
                  <div key={t.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-200">{t.label}</span>
                      <span className="tabular-nums text-slate-500 dark:text-slate-400">
                        {t.obtained}/{t.max} ({t.percentage}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          t.percentage >= 75
                            ? 'bg-emerald-600'
                            : t.percentage >= 50
                            ? 'bg-amber-500'
                            : 'bg-red-600'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(2, t.percentage))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] p-5 space-y-4">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Difficulty &amp; Recommendations
              </h2>
              <div className="space-y-2">
                {r.difficultyBreakdown.map((d) => (
                  <div key={d.label} className="flex items-center justify-between text-xs">
                    <span className="text-slate-700 dark:text-slate-300">{d.label}</span>
                    <span className="font-medium tabular-nums text-slate-900 dark:text-slate-100">
                      {d.obtained}/{d.max} marks · {d.percentage}%
                    </span>
                  </div>
                ))}
              </div>
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                <p className="font-semibold text-slate-900 dark:text-white">Next Steps</p>
                <ul className="list-disc pl-4 space-y-1">
                  {r.recommendations.map((rec, i) => (
                    <li key={i}>{rec}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Question-by-Question Review */}
          <div className="space-y-3">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Detailed Review &amp; Explanations
            </h2>
            {r.evaluations.map((ev) => {
              const Icon =
                ev.status === 'correct'
                  ? CheckCircle2
                  : ev.status === 'partial'
                  ? AlertTriangle
                  : ev.status === 'incorrect'
                  ? XCircle
                  : MinusCircle;
              const statusColor =
                ev.status === 'correct'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : ev.status === 'partial'
                  ? 'text-amber-700 dark:text-amber-400'
                  : ev.status === 'incorrect'
                  ? 'text-red-700 dark:text-red-400'
                  : 'text-slate-500 dark:text-slate-400';

              return (
                <div
                  key={ev.questionId}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] p-5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                      <Icon className={`w-4 h-4 ${statusColor}`} />
                      <span className="tabular-nums">Question {ev.number}</span>
                      <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                        · {ev.topic} · {ev.format}
                      </span>
                    </div>
                    <span className={`text-xs font-semibold tabular-nums ${statusColor}`}>
                      {ev.obtainedMarks} / {ev.maxMarks} marks ({ev.status})
                      {ev.isAiEvaluated ? ' · Rubric graded' : ''}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-lg bg-slate-50 dark:bg-[#181C26] p-3">
                      <p className="font-semibold text-slate-600 dark:text-slate-400 mb-1">Your Answer</p>
                      <div className="text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                        {ev.userAnswer ? (
                          <MarkdownRenderer content={ev.userAnswer} className="[&>p]:m-0" />
                        ) : (
                          '(Unanswered)'
                        )}
                      </div>
                    </div>
                    <div className="rounded-lg bg-slate-50 dark:bg-[#181C26] p-3">
                      <p className="font-semibold text-slate-600 dark:text-slate-400 mb-1">Expected Answer</p>
                      <div className="text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                        <MarkdownRenderer content={ev.correctAnswer} className="[&>p]:m-0" />
                      </div>
                    </div>
                  </div>
                  <p className="text-[13px] text-slate-700 dark:text-slate-300">
                    <span className="font-semibold">Feedback:</span> {ev.feedback}
                  </p>
                  {ev.explanation && (
                    <div className="text-[13px] text-slate-600 dark:text-slate-400">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">Explanation: </span>
                      <MarkdownRenderer content={ev.explanation} className="inline [&>p]:inline" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'taking' && selectedPaper) {
    const q = selectedPaper.questions[currentIndex] ?? selectedPaper.questions[0];
    const isMarked = marked.includes(q.id);
    const currentAnswer = answers[q.id] ?? '';
    const answeredCount = selectedPaper.questions.filter((item) => (answers[item.id] ?? '').trim().length > 0).length;
    const isLowTime = remainingSeconds < 120;

    return (
      <div className="flex h-full flex-col">
        {/* Exam Top Status Strip */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#141720] px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <h1 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
              {selectedPaper.title}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {answeredCount}/{selectedPaper.questions.length} answered · {marked.length} marked · {selectedPaper.totalMarks} total marks
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-mono font-semibold tabular-nums ${
                isLowTime
                  ? 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#10131A] text-slate-900 dark:text-slate-100'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>{formatTimer(remainingSeconds)}</span>
            </div>

            <button
              type="button"
              onClick={() => setConfirmSubmit(true)}
              disabled={isSubmitting}
              className="rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isSubmitting ? 'Evaluating...' : 'Submit Examination'}
            </button>
          </div>
        </div>

        {/* Main Exam Layout */}
        <div className="flex-1 overflow-y-auto custom-scrollbar">
          <div className="mx-auto max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-6 px-4 py-6 sm:px-6">
            {/* Active Question Panel */}
            <div className="lg:col-span-8 space-y-5">
              {timeExpiredNotice && (
                <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-200">
                  Time is up! Submitting your examination automatically.
                </div>
              )}
              {submitError && (
                <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300">
                  {submitError}
                </div>
              )}

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      Question {q.number} of {selectedPaper.questions.length}
                    </span>{' '}
                    · {q.section} · {q.format} · {q.difficulty}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                      {q.marks} {q.marks === 1 ? 'mark' : 'marks'}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleMark(q.id)}
                      aria-pressed={isMarked}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                        isMarked
                          ? 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300'
                          : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Flag className="w-3.5 h-3.5" />
                      <span>{isMarked ? 'Marked' : 'Mark for Review'}</span>
                    </button>
                  </div>
                </div>

                <div className="text-[16px] leading-relaxed text-slate-900 dark:text-slate-100">
                  <MarkdownRenderer content={q.prompt} />
                </div>

                {q.diagramHint && (
                  <p className="rounded-lg bg-slate-50 dark:bg-[#181C26] p-3 text-xs text-slate-600 dark:text-slate-300">
                    Diagram Reference: {q.diagramHint}
                  </p>
                )}

                {/* Answer Input */}
                {(() => {
                  const effectiveOptions =
                    q.options && q.options.length > 0
                      ? q.options
                      : q.format === 'True or False'
                      ? ['True', 'False']
                      : undefined;
                  return effectiveOptions && isObjectiveFormat(q.format) ? (
                    <div className="space-y-2.5">
                      <div className="space-y-2.5" role="radiogroup" aria-label={`Options for question ${q.number}`}>
                        {effectiveOptions.map((opt) => {
                          const selected = currentAnswer === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                              className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-[14.5px] transition-colors cursor-pointer ${
                                selected
                                  ? 'border-blue-700 bg-blue-50/70 dark:bg-blue-950/30 text-slate-900 dark:text-white font-medium'
                                  : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 text-slate-800 dark:text-slate-200'
                              }`}
                            >
                              <span
                                className={`h-4 w-4 rounded-full border-2 shrink-0 flex items-center justify-center ${
                                  selected ? 'border-blue-700' : 'border-slate-400'
                                }`}
                              >
                                {selected && <span className="h-2 w-2 rounded-full bg-blue-700" />}
                              </span>
                              <span className="min-w-0 flex-1">
                                <MarkdownRenderer content={opt} className="inline [&>p]:inline" />
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      {currentAnswer && (
                        <button
                          type="button"
                          onClick={() =>
                            setAnswers((prev) => {
                              const next = { ...prev };
                              delete next[q.id];
                              return next;
                            })
                          }
                          className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                        >
                          Clear response
                        </button>
                      )}
                    </div>
                  ) : (
                    <div>
                      <label
                        htmlFor={`ans-${q.id}`}
                        className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                      >
                        Your Answer (auto-saved)
                      </label>
                      <textarea
                        id={`ans-${q.id}`}
                        value={currentAnswer}
                        onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                        rows={q.format === 'Long Answer' || q.format === 'Case-Based' ? 8 : 4}
                        placeholder="Write your answer clearly here. Show formulas or steps for partial credit..."
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-[#10131A] p-3.5 text-[14.5px] text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  );
                })()}

                {revealKeyConfirmed && (
                  <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/25 p-3 text-xs space-y-1 text-slate-800 dark:text-slate-200">
                    <div>
                      <span className="font-semibold">Answer Key: </span>
                      <MarkdownRenderer content={q.correctAnswer} className="inline [&>p]:inline" />
                    </div>
                    {q.explanation && (
                      <div>
                        <MarkdownRenderer content={q.explanation} className="inline [&>p]:inline" />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Navigation Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                  disabled={currentIndex === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Previous</span>
                </button>

                <button
                  type="button"
                  onClick={() => setRevealKeyConfirmed((v) => !v)}
                  className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 underline underline-offset-2 cursor-pointer"
                >
                  {revealKeyConfirmed ? 'Hide Answer Key' : 'Reveal Answer Key'}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setCurrentIndex((i) => Math.min(selectedPaper.questions.length - 1, i + 1))
                  }
                  disabled={currentIndex >= selectedPaper.questions.length - 1}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 px-4 py-2 text-sm font-medium text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-40 cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Question Palette */}
            <aside className="lg:col-span-4 space-y-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#151821] p-4 space-y-4">
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Question Navigator
                </h2>
                <div className="grid grid-cols-5 gap-2">
                  {selectedPaper.questions.map((item, idx) => {
                    const isCurrent = idx === currentIndex;
                    const isAnswered = (answers[item.id] ?? '').trim().length > 0;
                    const isRev = marked.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setCurrentIndex(idx)}
                        aria-label={`Jump to question ${item.number}`}
                        className={`h-10 rounded-lg border text-sm font-semibold tabular-nums transition-colors cursor-pointer ${
                          isCurrent
                            ? 'border-blue-700 bg-blue-700 text-white'
                            : isRev
                            ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                            : isAnswered
                            ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-300'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#10131A] text-slate-700 dark:text-slate-300 hover:border-slate-400'
                        }`}
                      >
                        {item.number}
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-[11.5px] text-slate-600 dark:text-slate-400">
                  <span>Current: Blue</span>
                  <span>Answered: Green</span>
                  <span>Marked: Amber</span>
                  <span>Unanswered: Neutral</span>
                </div>
                <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
                  Answers save automatically as you work.
                </p>
              </div>
            </aside>
          </div>
        </div>

        {/* Submit Confirmation Modal */}
        {confirmSubmit && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]"
            role="dialog"
            aria-modal="true"
            aria-label="Confirm submission"
          >
            <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151821] p-6 shadow-xl space-y-4">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Submit Examination?
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                You have answered <strong className="tabular-nums">{answeredCount}</strong> out of{' '}
                <strong className="tabular-nums">{selectedPaper.questions.length}</strong> questions.
                Objective items will be graded automatically and written answers will be evaluated against the rubric.
              </p>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmSubmit(false)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Continue Exam
                </button>
                <button
                  type="button"
                  onClick={handleSubmitExam}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                >
                  <span>Submit &amp; Evaluate</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Grading Overlay */}
        {isSubmitting && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]">
            <div className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151821] px-6 py-4 shadow-xl text-sm font-medium text-slate-900 dark:text-white">
              <Loader2 className="w-5 h-5 animate-spin text-blue-700 dark:text-blue-400" />
              <span>Evaluating your answers and generating report...</span>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Lobby: choose a paper or go generate one
  return (
    <div className="h-full overflow-y-auto custom-scrollbar">
      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Interactive Exam Mode
          </h1>
          <p className="mt-1.5 text-[14.5px] text-slate-600 dark:text-slate-300">
            Attempt your generated examination papers with a live countdown timer, auto-saved answers, review markers, and detailed AI rubric feedback.
          </p>
        </div>

        {papers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 px-6 py-12 text-center space-y-3">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              No examination papers yet
            </h2>
            <p className="mx-auto max-w-md text-sm text-slate-500 dark:text-slate-400">
              Generate a customized paper in Test Generator first, then launch it right here to take a timed test.
            </p>
            <button
              type="button"
              onClick={onNavigateTestGenerator}
              className="mt-2 inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer"
            >
              <span>Open Test Generator</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {papers.map((paper) => {
              const hasDraft = activeDraft?.paperId === paper.id;
              return (
                <div
                  key={paper.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] p-5"
                >
                  <div className="min-w-0 flex-1">
                    <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white truncate">
                      {paper.title}
                    </h2>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {paper.subject} · {paper.academicLevel} · {paper.questions.length} questions · {paper.totalMarks} marks · {paper.durationMinutes} min · {paper.difficulty}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {hasDraft ? (
                      <>
                        <button
                          type="button"
                          onClick={() => resumeDraftExam(paper)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Resume Attempt</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => startFreshExam(paper)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <span>Restart</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => startFreshExam(paper)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Start Exam</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
