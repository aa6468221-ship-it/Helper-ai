import { BarChart3, Download, Eye, Target, Trash2 } from 'lucide-react';
import type { ExamResult, StudentProfile, StudyMaterialItem } from '../types';
import { computeAggregatePerformance, formatTimer } from '../utils/examMath';
import { exportPerformanceReportPdf } from '../utils/pdfExport';

interface PerformanceViewProps {
  profile: StudentProfile;
  results: ExamResult[];
  studyMaterials: StudyMaterialItem[];
  savedCount: number;
  onViewResult: (result: ExamResult) => void;
  onDeleteResult: (resultId: string) => void;
  onPracticeWeakTopic: (subject: string, topic: string) => void;
  onStartTestGenerator: () => void;
}

export function PerformanceView({
  profile,
  results,
  studyMaterials,
  savedCount,
  onViewResult,
  onDeleteResult,
  onPracticeWeakTopic,
  onStartTestGenerator,
}: PerformanceViewProps) {
  const agg = computeAggregatePerformance(results);
  const recentOrdered = [...results].sort(
    (a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
  );

  return (
    <div className="h-full overflow-y-auto custom-scrollbar">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 space-y-8">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Learning Progress &amp; Performance
          </h1>
          <p className="mt-1.5 text-[14.5px] text-slate-600 dark:text-slate-300">
            {profile.name ? `${profile.name} · ` : ''}Track completed examinations, score trends, weak topics, and study resources in one place.
          </p>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#151821] p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Tests Completed</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {agg.totalExams}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#151821] p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Average Score</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-blue-700 dark:text-blue-400">
              {agg.totalExams > 0 ? `${agg.averagePercentage}%` : '—'}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#151821] p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Best Score</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
              {agg.totalExams > 0 ? `${agg.bestPercentage}%` : '—'}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#151821] p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Study Assets</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {studyMaterials.length + savedCount}
            </p>
          </div>
        </div>

        {results.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 px-6 py-14 text-center space-y-3">
            <BarChart3 className="mx-auto w-9 h-9 text-slate-400" />
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              No exam attempts recorded yet
            </h2>
            <p className="mx-auto max-w-md text-sm text-slate-500 dark:text-slate-400">
              Your real scores, topic breakdowns, and study recommendations will appear here after you complete an exam in Exam Mode.
            </p>
            <button
              type="button"
              onClick={onStartTestGenerator}
              className="mt-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer"
            >
              Create Your First Test Paper
            </button>
          </div>
        ) : (
          <div className="space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Weak Topics */}
              <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] p-5 space-y-4">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Topics Needing Practice
                </h2>
                {agg.overallWeakTopics.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    All tested topics are currently at or above 70%. Try raising the difficulty level for your next challenge.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {agg.overallWeakTopics.map((wt) => (
                      <div
                        key={`${wt.subject}::${wt.topic}`}
                        className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-2.5 last:border-0 last:pb-0"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {wt.topic}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {wt.subject} · {wt.avgPercentage}% average · {wt.count} question{wt.count === 1 ? '' : 's'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onPracticeWeakTopic(wt.subject, wt.topic)}
                          className="inline-flex items-center gap-1 rounded-md border border-blue-600/40 px-2.5 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Target className="w-3.5 h-3.5" />
                          <span>Practice</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Subject Breakdown & Recent Score History */}
              <div className="lg:col-span-7 space-y-6">
                {agg.subjectBreakdown.length > 0 && (
                  <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] p-5 space-y-4">
                    <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      Subject Breakdown
                    </h2>
                    <div className="space-y-3">
                      {agg.subjectBreakdown.map((sb) => (
                        <div key={sb.subject} className="space-y-1">
                          <div className="flex items-center justify-between text-xs gap-2">
                            <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                              {sb.subject}
                            </span>
                            <span className="tabular-nums text-slate-600 dark:text-slate-400 shrink-0">
                              {sb.avgPercentage}% avg · best {sb.bestPercentage}% ({sb.examsCount}{' '}
                              {sb.examsCount === 1 ? 'exam' : 'exams'})
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                sb.avgPercentage >= 75
                                  ? 'bg-emerald-600'
                                  : sb.avgPercentage >= 50
                                  ? 'bg-blue-600'
                                  : 'bg-red-600'
                              }`}
                              style={{ width: `${Math.max(2, Math.min(100, sb.avgPercentage))}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] p-5 space-y-4">
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Recent Score History
                  </h2>
                  <div className="space-y-3">
                    {recentOrdered.slice(0, 6).map((res) => (
                      <div key={res.id} className="space-y-1">
                        <div className="flex items-center justify-between text-xs gap-2">
                          <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                            {res.paperTitle}
                          </span>
                          <span className="tabular-nums text-slate-600 dark:text-slate-400 shrink-0">
                            {res.percentage}% ({res.totalMarksObtained}/{res.maxMarks})
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              res.percentage >= 75
                                ? 'bg-emerald-600'
                                : res.percentage >= 50
                                ? 'bg-blue-600'
                                : 'bg-red-600'
                            }`}
                            style={{ width: `${Math.max(2, Math.min(100, res.percentage))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </div>

            {/* Full History Table */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141720] overflow-hidden">
              <div className="border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Examination Attempts ({recentOrdered.length})
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50/70 dark:bg-[#181C26] text-xs font-semibold text-slate-600 dark:text-slate-400">
                    <tr>
                      <th className="px-5 py-3">Examination</th>
                      <th className="px-4 py-3">Subject</th>
                      <th className="px-4 py-3">Difficulty</th>
                      <th className="px-4 py-3 text-right">Score</th>
                      <th className="px-4 py-3 text-right">Time</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {recentOrdered.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-[#181C26]/50">
                        <td className="px-5 py-3 font-medium text-slate-900 dark:text-slate-100">
                          <div>{r.paperTitle}</div>
                          <div className="text-xs font-normal text-slate-500 dark:text-slate-400">
                            {new Date(r.completedAt).toLocaleDateString()}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{r.subject}</td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{r.difficulty}</td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900 dark:text-white">
                          {r.totalMarksObtained}/{r.maxMarks} ({r.percentage}%)
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                          {formatTimer(r.durationSpentSeconds)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onViewResult(r)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Report</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => exportPerformanceReportPdf(r)}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              aria-label={`Download PDF report for ${r.paperTitle}`}
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteResult(r.id)}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              aria-label={`Delete attempt ${r.paperTitle}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
