import type {
  BreakdownStat,
  Conversation,
  DifficultyLevel,
  ExamResult,
  QuestionEvaluation,
  TestPaper,
  TestQuestion,
} from '../types';

/** Validate a URL to only allow safe http/https schemes. */
export function sanitizeExternalUrl(rawUrl: string | undefined | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/** Extract clean hostname without leading www. */
export function getDomainLabel(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return rawUrl;
  }
}

/** Identify whether a question format is graded automatically as objective. */
export function isObjectiveFormat(format: TestQuestion['format']): boolean {
  return (
    format === 'MCQ' ||
    format === 'True or False' ||
    format === 'Fill in the Blanks' ||
    format === 'Assertion and Reasoning'
  );
}

/** Normalize answers for reliable objective comparison. */
export function normalizeObjectiveAnswer(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/^[(\[]?([a-d])[)\].:\-\s]+.*$/i, (match, letter: string) => {
      // If user or key starts with "A)" or "A." and is very short, preserve option letter
      if (match.trim().length <= 4) return letter.toLowerCase();
      return match.trim().toLowerCase();
    })
    .replace(/[.,;:!?'"`]+$/g, '')
    .replace(/\s+/g, ' ');
}

/** Extract leading option letter (a/b/c/d) when comparing MCQs. */
export function extractOptionLetter(value: string): string | null {
  const trimmed = value.trim();
  const solo = trimmed.match(/^[(\[]?([a-dA-D])[)\].]?$/);
  if (solo) return solo[1].toLowerCase();
  const prefix = trimmed.match(/^[(\[]?([a-dA-D])[)\].:\-]\s+/);
  if (prefix) return prefix[1].toLowerCase();
  return null;
}

/** Check if a student's objective answer matches the canonical answer key. */
export function isObjectiveAnswerCorrect(
  userAnswer: string,
  correctAnswer: string,
  options?: string[]
): boolean {
  const uRaw = userAnswer.trim();
  const cRaw = correctAnswer.trim();
  if (!uRaw || !cRaw) return false;

  if (normalizeObjectiveAnswer(uRaw) === normalizeObjectiveAnswer(cRaw)) {
    return true;
  }

  const uLetter = extractOptionLetter(uRaw);
  const cLetter = extractOptionLetter(cRaw);

  if (uLetter && cLetter && uLetter === cLetter) {
    return true;
  }

  // Handle cases where one side is an option letter (e.g. "B") and the other is the option text
  if (options && options.length > 0) {
    const letterIndex = (letter: string) => letter.charCodeAt(0) - 97;
    if (cLetter && !uLetter) {
      const opt = options[letterIndex(cLetter)];
      if (opt && normalizeObjectiveAnswer(stripOptionPrefix(opt)) === normalizeObjectiveAnswer(uRaw)) {
        return true;
      }
    }
    if (uLetter && !cLetter) {
      const opt = options[letterIndex(uLetter)];
      if (opt && normalizeObjectiveAnswer(stripOptionPrefix(opt)) === normalizeObjectiveAnswer(cRaw)) {
        return true;
      }
    }
  }

  // True/False shortcuts
  const trueSet = new Set(['true', 't', 'yes']);
  const falseSet = new Set(['false', 'f', 'no']);
  const uNorm = uRaw.toLowerCase();
  const cNorm = cRaw.toLowerCase();
  if (trueSet.has(uNorm) && trueSet.has(cNorm)) return true;
  if (falseSet.has(uNorm) && falseSet.has(cNorm)) return true;

  return false;
}

export function stripOptionPrefix(option: string): string {
  return option.replace(/^[(\[]?[a-dA-D][)\].:\-]\s+/, '').trim();
}

/**
 * Reconcile question marks so they ALWAYS add up strictly to `targetTotalMarks`.
 * Preserves relative weights and distributes rounding differences evenly.
 */
export function reconcileQuestionMarks(
  questions: TestQuestion[],
  targetTotalMarks: number
): TestQuestion[] {
  if (questions.length === 0) return [];
  const safeTarget = Math.max(questions.length, Math.round(targetTotalMarks));

  const currentSum = questions.reduce((sum, q) => sum + (Number(q.marks) > 0 ? Number(q.marks) : 1), 0);
  if (currentSum === safeTarget && questions.every((q) => Number.isInteger(q.marks) && q.marks >= 1)) {
    return questions.map((q, idx) => ({ ...q, number: idx + 1 }));
  }

  const normalized = questions.map((q, idx) => {
    const rawMark = Number(q.marks) > 0 ? Number(q.marks) : 1;
    const scaled = (rawMark / currentSum) * safeTarget;
    return {
      idx,
      base: Math.max(1, Math.floor(scaled)),
      remainder: scaled - Math.floor(scaled),
    };
  });

  let assigned = normalized.reduce((s, x) => s + x.base, 0);

  if (assigned < safeTarget) {
    const byLargestRemainder = [...normalized].sort((a, b) => b.remainder - a.remainder);
    let i = 0;
    while (assigned < safeTarget) {
      byLargestRemainder[i % byLargestRemainder.length].base += 1;
      assigned += 1;
      i += 1;
    }
  } else if (assigned > safeTarget) {
    const bySmallestRemainder = [...normalized].sort((a, b) => a.remainder - b.remainder || b.base - a.base);
    let guard = 0;
    while (assigned > safeTarget && guard < 1000) {
      guard += 1;
      const candidate = bySmallestRemainder.find((x) => x.base > 1);
      if (!candidate) break;
      candidate.base -= 1;
      assigned -= 1;
    }
  }

  const marksMap = new Map<number, number>(normalized.map((x) => [x.idx, x.base]));
  return questions.map((q, idx) => ({
    ...q,
    number: idx + 1,
    marks: marksMap.get(idx) ?? 1,
  }));
}

/** Build topic-wise and difficulty-wise breakdowns and classify strong/weak topics. */
export function buildExamResult(
  paper: TestPaper,
  evaluations: QuestionEvaluation[],
  durationSpentSeconds: number,
  recommendations: string[] = []
): ExamResult {
  const maxMarks = evaluations.reduce((sum, e) => sum + e.maxMarks, 0);
  const totalMarksObtained = Number(
    evaluations.reduce((sum, e) => sum + Math.max(0, Math.min(e.maxMarks, e.obtainedMarks)), 0).toFixed(2)
  );
  const percentage = maxMarks > 0 ? Number(((totalMarksObtained / maxMarks) * 100).toFixed(1)) : 0;

  const correctCount = evaluations.filter((e) => e.status === 'correct').length;
  const partialCount = evaluations.filter((e) => e.status === 'partial').length;
  const incorrectCount = evaluations.filter((e) => e.status === 'incorrect').length;
  const unansweredCount = evaluations.filter((e) => e.status === 'unanswered').length;

  const topicMap = new Map<string, BreakdownStat>();
  const diffMap = new Map<DifficultyLevel, BreakdownStat>();

  for (const ev of evaluations) {
    const topicKey = ev.topic.trim() || paper.subject;
    const t = topicMap.get(topicKey) ?? {
      label: topicKey,
      obtained: 0,
      max: 0,
      percentage: 0,
      totalQuestions: 0,
      correctCount: 0,
    };
    t.obtained += ev.obtainedMarks;
    t.max += ev.maxMarks;
    t.totalQuestions += 1;
    if (ev.status === 'correct') t.correctCount += 1;
    topicMap.set(topicKey, t);

    const d = diffMap.get(ev.difficulty) ?? {
      label: ev.difficulty,
      obtained: 0,
      max: 0,
      percentage: 0,
      totalQuestions: 0,
      correctCount: 0,
    };
    d.obtained += ev.obtainedMarks;
    d.max += ev.maxMarks;
    d.totalQuestions += 1;
    if (ev.status === 'correct') d.correctCount += 1;
    diffMap.set(ev.difficulty, d);
  }

  const finalizeStats = (stats: BreakdownStat[]) =>
    stats.map((s) => ({
      ...s,
      obtained: Number(s.obtained.toFixed(2)),
      percentage: s.max > 0 ? Number(((s.obtained / s.max) * 100).toFixed(1)) : 0,
    }));

  const topicBreakdown = finalizeStats(Array.from(topicMap.values())).sort((a, b) => a.percentage - b.percentage);
  const difficultyBreakdown = finalizeStats(Array.from(diffMap.values()));

  const strongTopics = topicBreakdown.filter((t) => t.percentage >= 75).map((t) => t.label);
  const weakTopics = topicBreakdown.filter((t) => t.percentage < 60).map((t) => t.label);

  const fallbackRecs: string[] = [];
  if (weakTopics.length > 0) {
    fallbackRecs.push(`Focus your next revision session on: ${weakTopics.join(', ')}.`);
    fallbackRecs.push(`Generate a targeted chapter-wise practice set for ${weakTopics[0]} at medium difficulty.`);
  }
  if (unansweredCount > 0) {
    fallbackRecs.push(`You left ${unansweredCount} question${unansweredCount === 1 ? '' : 's'} unanswered. Practice pacing with a timed mini-test.`);
  }
  if (fallbackRecs.length === 0) {
    fallbackRecs.push('Solid mastery across tested topics. Try the next difficulty tier to strengthen exam readiness.');
  }

  return {
    id: `res_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    paperId: paper.id,
    paperTitle: paper.title,
    subject: paper.subject,
    academicLevel: paper.academicLevel,
    difficulty: paper.difficulty,
    examType: paper.examType,
    completedAt: new Date().toISOString(),
    durationSpentSeconds: Math.max(0, Math.round(durationSpentSeconds)),
    totalMarksObtained,
    maxMarks,
    percentage,
    correctCount,
    partialCount,
    incorrectCount,
    unansweredCount,
    strongTopics,
    weakTopics,
    topicBreakdown,
    difficultyBreakdown,
    recommendations: recommendations.length > 0 ? recommendations : fallbackRecs,
    evaluations,
  };
}

/** Format seconds into MM:SS or HH:MM:SS for exam countdown timers. */
export function formatTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  return `${pad(mins)}:${pad(secs)}`;
}

/** Filter and sort conversations for sidebar history search (pinned first, newest first). */
export function filterAndSortConversations(
  conversations: Conversation[],
  searchQuery: string
): { pinned: Conversation[]; recent: Conversation[] } {
  const q = searchQuery.trim().toLowerCase();
  const matches = q
    ? conversations.filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          (c.subject && c.subject.toLowerCase().includes(q)) ||
          c.messages.some((m) => m.content.toLowerCase().includes(q))
      )
    : conversations;

  const sorted = [...matches].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );

  return {
    pinned: sorted.filter((c) => c.pinned),
    recent: sorted.filter((c) => !c.pinned),
  };
}

/** Compute overall academic progress metrics from saved exam results. */
export function computeAggregatePerformance(results: ExamResult[]): {
  totalExams: number;
  averagePercentage: number;
  bestPercentage: number;
  totalQuestionsAttempted: number;
  overallWeakTopics: Array<{ topic: string; subject: string; avgPercentage: number; count: number }>;
  subjectBreakdown: Array<{ subject: string; examsCount: number; avgPercentage: number; bestPercentage: number }>;
  recentSubjects: string[];
} {
  if (results.length === 0) {
    return {
      totalExams: 0,
      averagePercentage: 0,
      bestPercentage: 0,
      totalQuestionsAttempted: 0,
      overallWeakTopics: [],
      subjectBreakdown: [],
      recentSubjects: [],
    };
  }

  const avg = results.reduce((sum, r) => sum + r.percentage, 0) / results.length;
  const best = Math.max(...results.map((r) => r.percentage));
  const attempted = results.reduce(
    (sum, r) => sum + r.correctCount + r.partialCount + r.incorrectCount,
    0
  );

  const topicScores = new Map<
    string,
    { topic: string; subject: string; obtained: number; max: number; count: number }
  >();
  const subjectStats = new Map<
    string,
    { subject: string; count: number; totalPct: number; bestPct: number }
  >();
  const subjectSet = new Set<string>();

  const ordered = [...results].sort(
    (a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
  );

  for (const res of ordered) {
    const subjLabel = res.subject.trim() || 'General';
    const subjKey = subjLabel.toLowerCase();
    subjectSet.add(subjLabel);

    const prevSubj = subjectStats.get(subjKey) ?? {
      subject: subjLabel,
      count: 0,
      totalPct: 0,
      bestPct: 0,
    };
    prevSubj.count += 1;
    prevSubj.totalPct += res.percentage;
    prevSubj.bestPct = Math.max(prevSubj.bestPct, res.percentage);
    subjectStats.set(subjKey, prevSubj);

    for (const tb of res.topicBreakdown) {
      const topicLabel = tb.label.trim() || subjLabel;
      const key = `${subjKey}::${topicLabel.toLowerCase()}`;
      const prev = topicScores.get(key) ?? {
        topic: topicLabel,
        subject: subjLabel,
        obtained: 0,
        max: 0,
        count: 0,
      };
      prev.obtained += tb.obtained;
      prev.max += tb.max;
      prev.count += tb.totalQuestions;
      topicScores.set(key, prev);
    }
  }

  const overallWeakTopics = Array.from(topicScores.values())
    .map((v) => ({
      topic: v.topic,
      subject: v.subject,
      avgPercentage: v.max > 0 ? Number(((v.obtained / v.max) * 100).toFixed(1)) : 0,
      count: v.count,
    }))
    .filter((t) => t.avgPercentage < 70)
    .sort((a, b) => a.avgPercentage - b.avgPercentage)
    .slice(0, 8);

  const subjectBreakdown = Array.from(subjectStats.values())
    .map((s) => ({
      subject: s.subject,
      examsCount: s.count,
      avgPercentage: Number((s.totalPct / s.count).toFixed(1)),
      bestPercentage: Number(s.bestPct.toFixed(1)),
    }))
    .sort((a, b) => b.avgPercentage - a.avgPercentage);

  return {
    totalExams: results.length,
    averagePercentage: Number(avg.toFixed(1)),
    bestPercentage: Number(best.toFixed(1)),
    totalQuestionsAttempted: attempted,
    overallWeakTopics,
    subjectBreakdown,
    recentSubjects: Array.from(subjectSet).slice(0, 6),
  };
}

/** Generate a concise title from a student's first chat message. */
export function deriveConversationTitle(text: string): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'New Study Chat';
  if (cleaned.length <= 46) return cleaned;
  return `${cleaned.slice(0, 44).trimEnd()}…`;
}

/** Parse flashcard JSON safely if returned inside markdown fences or plain JSON. */
export function safeExtractJson<T>(raw: string): T | null {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) {
      try {
        return JSON.parse(fenced[1].trim()) as T;
      } catch {
        return null;
      }
    }
    const startObj = trimmed.indexOf('{');
    const endObj = trimmed.lastIndexOf('}');
    if (startObj !== -1 && endObj > startObj) {
      try {
        return JSON.parse(trimmed.slice(startObj, endObj + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}
