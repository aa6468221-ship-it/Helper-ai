import type {
  DifficultyLevel,
  ExamType,
  ExplanationStyle,
  QuestionFormat,
  StudyMaterialType,
} from '../types';

export interface SubjectCategory {
  category: string;
  subjects: string[];
}

export const SUBJECT_CATALOG: SubjectCategory[] = [
  {
    category: 'Science',
    subjects: [
      'Physics',
      'Chemistry',
      'Biology',
      'General Science',
      'Environmental Science',
      'Astronomy',
    ],
  },
  {
    category: 'Mathematics',
    subjects: [
      'Mathematics',
      'Algebra',
      'Geometry',
      'Trigonometry',
      'Calculus',
      'Statistics',
      'Probability',
      'Linear Algebra',
      'Discrete Mathematics',
    ],
  },
  {
    category: 'Languages',
    subjects: [
      'English',
      'Hindi',
      'Sanskrit',
      'French',
      'Spanish',
      'German',
      'Japanese',
      'Arabic',
    ],
  },
  {
    category: 'Humanities',
    subjects: [
      'History',
      'Geography',
      'Political Science',
      'Sociology',
      'Psychology',
      'Philosophy',
      'Literature',
    ],
  },
  {
    category: 'Commerce',
    subjects: [
      'Accountancy',
      'Economics',
      'Business Studies',
      'Finance',
      'Entrepreneurship',
    ],
  },
  {
    category: 'Technology',
    subjects: [
      'Computer Science',
      'Programming',
      'Artificial Intelligence',
      'Machine Learning',
      'Cybersecurity',
      'Data Science',
      'Web Development',
    ],
  },
  {
    category: 'Higher Education',
    subjects: [
      'Engineering',
      'Electrical Engineering',
      'Mechanical Engineering',
      'Medical Sciences',
      'Law',
      'Management',
      'Architecture',
    ],
  },
];

export const ALL_SUBJECTS: string[] = SUBJECT_CATALOG.flatMap((c) => c.subjects);

export const ACADEMIC_LEVELS: string[] = [
  'Primary School (Grades 1–5)',
  'Middle School (Grades 6–8)',
  'Secondary School (Class 9–10)',
  'Higher Secondary (Class 11–12)',
  'Undergraduate / College',
  'Postgraduate / Master’s',
  'Doctoral / Research',
  'Competitive Examination Prep',
  'Independent Learner',
];

export const BOARD_SUGGESTIONS: string[] = [
  'General / International',
  'IB (International Baccalaureate)',
  'Cambridge IGCSE / A-Levels',
  'AP (Advanced Placement)',
  'CBSE',
  'ICSE / ISC',
  'State Board',
  'University / College Syllabus',
  'SAT / ACT / GRE / GMAT',
  'JEE / NEET / GATE',
];

export const LANGUAGES: string[] = [
  'English',
  'Hindi',
  'Spanish',
  'French',
  'German',
  'Sanskrit',
  'Arabic',
  'Portuguese',
  'Chinese (Simplified)',
  'Japanese',
  'Korean',
];

export const DIFFICULTY_LEVELS: Array<{ value: DifficultyLevel; label: string; hint: string }> = [
  { value: 'Easy', label: 'Easy', hint: 'Foundational recall & direct concepts' },
  { value: 'Medium', label: 'Medium', hint: 'Standard school/course proficiency' },
  { value: 'Hard', label: 'Hard', hint: 'Multi-step reasoning & application' },
  { value: 'Very Hard', label: 'Very Hard', hint: 'Deep synthesis & non-routine problems' },
  {
    value: 'Extremely Challenging',
    label: 'Extremely Challenging',
    hint: 'Advanced olympiad / competitive exam rigor',
  },
];

export const QUESTION_FORMATS: QuestionFormat[] = [
  'MCQ',
  'Fill in the Blanks',
  'True or False',
  'Very Short Answer',
  'Short Answer',
  'Long Answer',
  'Case-Based',
  'Assertion and Reasoning',
  'Numerical Problem',
  'Application-Based',
  'Diagram-Based',
];

export const EXAM_TYPES: ExamType[] = [
  'Class Test',
  'Chapter-Wise Test',
  'School Examination',
  'Half-Yearly Examination',
  'Annual Examination',
  'Board Examination Mock',
  'College Examination',
  'University Examination',
  'Competitive Exam Practice',
  'Full-Syllabus Mock Test',
];

export const STUDY_MATERIAL_TYPES: StudyMaterialType[] = [
  'Chapter Summary',
  'Detailed Notes',
  'Short Revision Notes',
  'Important Questions',
  'Important Definitions',
  'Formula Sheet',
  'Flashcards',
  'Mind Map',
  'Revision Guide',
  'Glossary',
  'Chapter Question Bank',
  'Practice Worksheet',
  'Solved Examples',
  'Topic Explanations',
];

export const EXPLANATION_STYLES: Array<{ value: ExplanationStyle; label: string; promptDirective: string }> = [
  { value: 'balanced', label: 'Balanced tutor', promptDirective: 'Explain clearly with structure, intuition, and accurate terminology suited to the student level.' },
  { value: 'simple', label: 'Simple language', promptDirective: 'Explain in plain, everyday language without unnecessary jargon; define any technical term used.' },
  { value: 'beginner', label: 'Beginner friendly', promptDirective: 'Assume zero prior background and build the concept gently from first principles using analogies.' },
  { value: 'step-by-step', label: 'Step by step', promptDirective: 'Break down the derivation, proof, or solution into clearly numbered, logical steps.' },
  { value: 'answer-only', label: 'Answer only', promptDirective: 'Provide only the final concise answer without lengthy commentary unless strictly required.' },
  { value: 'two-marks', label: '2-mark answer', promptDirective: 'Write a crisp, high-scoring 2-mark exam answer (2–4 concise sentences or 2 bullet points).' },
  { value: 'five-marks', label: '5-mark answer', promptDirective: 'Write a structured 5-mark exam answer with a brief intro, key points, equation/example, and short conclusion.' },
  { value: 'revision-points', label: 'Revision points', promptDirective: 'List the most important high-yield facts, formulas, and exam traps for quick revision.' },
  { value: 'full-chapter', label: 'Full chapter guide', promptDirective: 'Deliver a thorough, organized lesson covering definitions, core principles, formulas, examples, and summary.' },
];

export const STARTER_PROMPTS: Array<{ title: string; subtitle: string; prompt: string; webSearch?: boolean; imageSearch?: boolean }> = [
  {
    title: 'Solve step by step',
    subtitle: 'Calculus & physics derivations',
    prompt: 'Solve the integral ∫ x·e^(2x) dx step by step and explain how to choose u and dv.',
  },
  {
    title: 'Explain simply',
    subtitle: 'Biology & visual concepts',
    prompt: 'Explain how photosynthesis works in simple language and show the key chemical equations.',
    imageSearch: true,
  },
  {
    title: 'Exam-ready answer',
    subtitle: 'Structured 5-mark response',
    prompt: 'Write a crisp 5-mark examination answer comparing mitosis and meiosis with a clean comparison table.',
  },
  {
    title: 'Research with sources',
    subtitle: 'Live web citations',
    prompt: 'Summarize the latest confirmed Nobel Prize in Physics findings and cite official sources.',
    webSearch: true,
  },
];
