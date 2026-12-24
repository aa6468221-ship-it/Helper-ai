import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExamResult,
  computeAggregatePerformance,
  deriveConversationTitle,
  filterAndSortConversations,
  formatTimer,
  isObjectiveAnswerCorrect,
  reconcileQuestionMarks,
  sanitizeExternalUrl,
} from './examMath';
import type { Conversation, TestPaper, TestQuestion } from '../types';

const sampleQuestions: TestQuestion[] = [
  {
    id: 'q1',
    number: 1,
    section: 'Section A',
    format: 'MCQ',
    difficulty: 'Easy',
    topic: 'Kinematics',
    marks: 2,
    prompt: 'SI unit of acceleration?',
    options: ['A) m/s', 'B) m/s^2', 'C) km/h', 'D) N'],
    correctAnswer: 'B) m/s^2',
    markingScheme: '1 mark for correct option',
    explanation: 'Acceleration is rate of change of velocity.',
  },
  {
    id: 'q2',
    number: 2,
    section: 'Section A',
    format: 'True or False',
    difficulty: 'Medium',
    topic: 'Dynamics',
    marks: 3,
    prompt: 'Momentum is a scalar quantity.',
    correctAnswer: 'False',
    markingScheme: 'Full mark for False',
    explanation: 'Momentum has both magnitude and direction.',
  },
  {
    id: 'q3',
    number: 3,
    section: 'Section B',
    format: 'Short Answer',
    difficulty: 'Hard',
    topic: 'Optics',
    marks: 4,
    prompt: 'State Snell law.',
    correctAnswer: 'n1 sin(i) = n2 sin(r)',
    markingScheme: '2 marks equation, 2 marks variable definitions',
    explanation: 'Relates angles of incidence and refraction.',
  },
];

test('reconcileQuestionMarks adjusts marks to match requested total exactly', () => {
  const adjusted = reconcileQuestionMarks(sampleQuestions, 20);
  const sum = adjusted.reduce((s, q) => s + q.marks, 0);
  assert.equal(sum, 20);
  assert.deepEqual(
    adjusted.map((q) => q.number),
    [1, 2, 3]
  );
  assert.ok(adjusted.every((q) => Number.isInteger(q.marks) && q.marks >= 1));

  const shrunk = reconcileQuestionMarks(sampleQuestions, 5);
  assert.equal(shrunk.reduce((s, q) => s + q.marks, 0), 5);
});

test('isObjectiveAnswerCorrect handles letters, full text, and true/false', () => {
  const opts = ['A) m/s', 'B) m/s^2', 'C) km/h', 'D) N'];
  assert.equal(isObjectiveAnswerCorrect('B', 'B) m/s^2', opts), true);
  assert.equal(isObjectiveAnswerCorrect('m/s^2', 'B) m/s^2', opts), true);
  assert.equal(isObjectiveAnswerCorrect('A', 'B) m/s^2', opts), false);
  assert.equal(isObjectiveAnswerCorrect('f', 'False'), true);
  assert.equal(isObjectiveAnswerCorrect('true', 'False'), false);
});

test('buildExamResult computes score, percentage, strong/weak topics accurately', () => {
  const paper: TestPaper = {
    id: 'p1',
    title: 'Physics Test',
    academicLevel: 'Class 11',
    boardOrUniversity: 'General',
    subject: 'Physics',
    chapters: 'Mechanics',
    examType: 'Chapter-Wise Test',
    difficulty: 'Medium',
    totalMarks: 9,
    durationMinutes: 30,
    generalInstructions: [],
    questions: sampleQuestions,
    createdAt: '2026-01-01T00:00:00.000Z',
  };

  const result = buildExamResult(
    paper,
    [
      {
        questionId: 'q1',
        number: 1,
        topic: 'Kinematics',
        difficulty: 'Easy',
        format: 'MCQ',
        maxMarks: 2,
        obtainedMarks: 2,
        userAnswer: 'B',
        correctAnswer: 'B) m/s^2',
        status: 'correct',
        feedback: 'Correct',
        explanation: 'ok',
        isAiEvaluated: false,
      },
      {
        questionId: 'q2',
        number: 2,
        topic: 'Dynamics',
        difficulty: 'Medium',
        format: 'True or False',
        maxMarks: 3,
        obtainedMarks: 0,
        userAnswer: 'True',
        correctAnswer: 'False',
        status: 'incorrect',
        feedback: 'Incorrect',
        explanation: 'vector',
        isAiEvaluated: false,
      },
      {
        questionId: 'q3',
        number: 3,
        topic: 'Optics',
        difficulty: 'Hard',
        format: 'Short Answer',
        maxMarks: 4,
        obtainedMarks: 2,
        userAnswer: 'n1 sin i = n2 sin r',
        correctAnswer: 'n1 sin(i) = n2 sin(r)',
        status: 'partial',
        feedback: 'Missing definitions',
        explanation: 'ok',
        isAiEvaluated: true,
      },
    ],
    615
  );

  assert.equal(result.totalMarksObtained, 4);
  assert.equal(result.maxMarks, 9);
  assert.equal(result.percentage, 44.4);
  assert.deepEqual(result.strongTopics, ['Kinematics']);
  assert.deepEqual(result.weakTopics, ['Dynamics', 'Optics']);

  const agg = computeAggregatePerformance([result]);
  assert.equal(agg.totalExams, 1);
  assert.equal(agg.totalQuestionsAttempted, 3);
  assert.equal(agg.overallWeakTopics[0].topic, 'Dynamics');
});

test('sanitizeExternalUrl blocks unsafe schemes', () => {
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalUrl('data:text/html,<h1>x</h1>'), null);
  assert.equal(sanitizeExternalUrl('https://en.wikipedia.org/wiki/Cell'), 'https://en.wikipedia.org/wiki/Cell');
});

test('formatTimer renders MM:SS and HH:MM:SS cleanly', () => {
  assert.equal(formatTimer(75), '01:15');
  assert.equal(formatTimer(3661), '01:01:01');
  assert.equal(formatTimer(-5), '00:00');
});

test('filterAndSortConversations separates pinned and searches message text', () => {
  const convos: Conversation[] = [
    {
      id: 'c1',
      title: 'Calculus Limits',
      pinned: false,
      createdAt: '2026-01-01T10:00:00Z',
      updatedAt: '2026-01-02T10:00:00Z',
      messages: [{ id: 'm1', role: 'user', content: 'Explain L Hopital rule', createdAt: '2026-01-02T10:00:00Z' }],
    },
    {
      id: 'c2',
      title: 'Biology Notes',
      pinned: true,
      createdAt: '2026-01-01T08:00:00Z',
      updatedAt: '2026-01-01T09:00:00Z',
      messages: [{ id: 'm2', role: 'user', content: 'Explain mitosis stages', createdAt: '2026-01-01T09:00:00Z' }],
    },
  ];

  const all = filterAndSortConversations(convos, '');
  assert.equal(all.pinned.length, 1);
  assert.equal(all.pinned[0].id, 'c2');
  assert.equal(all.recent.length, 1);
  assert.equal(all.recent[0].id, 'c1');

  const hit = filterAndSortConversations(convos, 'mitosis');
  assert.equal(hit.pinned.length, 1);
  assert.equal(hit.recent.length, 0);
});

test('deriveConversationTitle truncates cleanly', () => {
  assert.equal(deriveConversationTitle('Short title'), 'Short title');
  const long = deriveConversationTitle('Explain the complete derivation of the Schrödinger wave equation in three dimensions');
  assert.ok(long.length <= 46);
  assert.ok(long.endsWith('…'));
});

test('computeAggregatePerformance isolates same topic names across subjects and reports subjectBreakdown', () => {
  const basePaper = (id: string, subject: string): TestPaper => ({
    id,
    title: `${subject} Quiz`,
    academicLevel: 'Class 12',
    boardOrUniversity: 'General',
    subject,
    chapters: 'Unit 1',
    examType: 'Class Test',
    difficulty: 'Medium',
    totalMarks: 10,
    durationMinutes: 15,
    generalInstructions: [],
    questions: [],
    createdAt: '2026-01-01T00:00:00.000Z',
  });

  const physicsRes = buildExamResult(
    basePaper('p_phys', 'Physics'),
    [
      {
        questionId: 'pq1',
        number: 1,
        topic: 'Definitions',
        difficulty: 'Easy',
        format: 'MCQ',
        maxMarks: 10,
        obtainedMarks: 4,
        userAnswer: 'A',
        correctAnswer: 'B',
        status: 'partial',
        feedback: 'Needs work',
        explanation: '',
        isAiEvaluated: false,
      },
    ],
    120
  );

  const historyRes = buildExamResult(
    basePaper('p_hist', 'History'),
    [
      {
        questionId: 'hq1',
        number: 1,
        topic: 'Definitions',
        difficulty: 'Easy',
        format: 'MCQ',
        maxMarks: 10,
        obtainedMarks: 9,
        userAnswer: 'A',
        correctAnswer: 'A',
        status: 'correct',
        feedback: 'Great',
        explanation: '',
        isAiEvaluated: false,
      },
    ],
    100
  );

  // History completed later so it would previously poison recentSubjects[0]
  physicsRes.completedAt = '2026-01-01T10:00:00.000Z';
  historyRes.completedAt = '2026-01-02T10:00:00.000Z';

  const agg = computeAggregatePerformance([physicsRes, historyRes]);
  assert.equal(agg.overallWeakTopics.length, 1);
  assert.equal(agg.overallWeakTopics[0].subject, 'Physics');
  assert.equal(agg.overallWeakTopics[0].topic, 'Definitions');
  assert.equal(agg.overallWeakTopics[0].avgPercentage, 40);
  assert.equal(agg.subjectBreakdown.length, 2);
  assert.equal(agg.subjectBreakdown[0].subject, 'History');
  assert.equal(agg.subjectBreakdown[0].avgPercentage, 90);
  assert.equal(agg.subjectBreakdown[1].subject, 'Physics');
  assert.equal(agg.subjectBreakdown[1].avgPercentage, 40);
});
