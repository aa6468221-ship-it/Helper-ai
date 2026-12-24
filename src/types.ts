export type ViewId =
  | 'chat'
  | 'study'
  | 'test-generator'
  | 'exam'
  | 'performance'
  | 'saved'
  | 'settings';

export type ThemeMode = 'light' | 'dark';

export type AIModelId = 'gemini-helium' | 'gemini-3.5-flash-lite';

export type ReasoningLevel = 'minimal' | 'low' | 'medium' | 'high';

export type ExplanationStyle =
  | 'balanced'
  | 'simple'
  | 'beginner'
  | 'step-by-step'
  | 'answer-only'
  | 'two-marks'
  | 'five-marks'
  | 'revision-points'
  | 'full-chapter';

export interface StudentProfile {
  name: string;
  academicLevel: string;
  boardOrUniversity: string;
  subjects: string[];
  preferredLanguage: string;
  learningStyle: string;
  examGoals: string;
  defaultExplanationStyle: ExplanationStyle;
  preferredModel: AIModelId;
  reasoningLevel: ReasoningLevel;
}

export interface Attachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  kind: 'image' | 'pdf' | 'document' | 'text';
  /** Base64 content without data URI prefix for images/PDFs */
  base64?: string;
  /** Extracted UTF-8 text for txt/md/docx/pptx/csv/code */
  extractedText?: string;
  /** Safe object/data URL for thumbnail previews (images only, stripped before localStorage save if large) */
  previewDataUrl?: string;
}

export interface WebSource {
  url: string;
  title: string;
  domain?: string;
}

export interface EducationalImage {
  id: string;
  title: string;
  imageUrl: string;
  thumbUrl: string;
  sourceUrl: string;
  attribution: string;
  license?: string;
  description?: string;
  width?: number;
  height?: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  attachments?: Omit<Attachment, 'base64'>[];
  sources?: WebSource[];
  images?: EducationalImage[];
  usedWebSearch?: boolean;
  usedImageSearch?: boolean;
  isError?: boolean;
  model?: string;
}

export interface Conversation {
  id: string;
  title: string;
  pinned: boolean;
  subject?: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export type DifficultyLevel =
  | 'Easy'
  | 'Medium'
  | 'Hard'
  | 'Very Hard'
  | 'Extremely Challenging';

export type QuestionFormat =
  | 'MCQ'
  | 'Fill in the Blanks'
  | 'True or False'
  | 'Very Short Answer'
  | 'Short Answer'
  | 'Long Answer'
  | 'Case-Based'
  | 'Assertion and Reasoning'
  | 'Numerical Problem'
  | 'Application-Based'
  | 'Diagram-Based';

export type ExamType =
  | 'Class Test'
  | 'Chapter-Wise Test'
  | 'School Examination'
  | 'Half-Yearly Examination'
  | 'Annual Examination'
  | 'Board Examination Mock'
  | 'College Examination'
  | 'University Examination'
  | 'Competitive Exam Practice'
  | 'Full-Syllabus Mock Test';

export interface TestConfig {
  title?: string;
  academicLevel: string;
  boardOrUniversity: string;
  subject: string;
  chapters: string;
  totalMarks: number;
  numQuestions: number;
  durationMinutes: number;
  difficulty: DifficultyLevel;
  questionFormats: QuestionFormat[];
  syllabusScope: 'complete' | 'selected';
  examType: ExamType;
  language: string;
  sourceContext?: string;
}

export interface TestQuestion {
  id: string;
  number: number;
  section: string;
  format: QuestionFormat;
  difficulty: DifficultyLevel;
  topic: string;
  marks: number;
  prompt: string;
  options?: string[];
  correctAnswer: string;
  markingScheme: string;
  explanation: string;
  diagramHint?: string;
}

export interface TestPaper {
  id: string;
  title: string;
  academicLevel: string;
  boardOrUniversity: string;
  subject: string;
  chapters: string;
  examType: ExamType;
  difficulty: DifficultyLevel;
  totalMarks: number;
  durationMinutes: number;
  generalInstructions: string[];
  questions: TestQuestion[];
  createdAt: string;
}

export interface QuestionEvaluation {
  questionId: string;
  number: number;
  topic: string;
  difficulty: DifficultyLevel;
  format: QuestionFormat;
  maxMarks: number;
  obtainedMarks: number;
  userAnswer: string;
  correctAnswer: string;
  status: 'correct' | 'partial' | 'incorrect' | 'unanswered';
  feedback: string;
  explanation: string;
  isAiEvaluated: boolean;
}

export interface BreakdownStat {
  label: string;
  obtained: number;
  max: number;
  percentage: number;
  totalQuestions: number;
  correctCount: number;
}

export interface ExamResult {
  id: string;
  paperId: string;
  paperTitle: string;
  subject: string;
  academicLevel: string;
  difficulty: DifficultyLevel;
  examType: ExamType;
  completedAt: string;
  durationSpentSeconds: number;
  totalMarksObtained: number;
  maxMarks: number;
  percentage: number;
  correctCount: number;
  partialCount: number;
  incorrectCount: number;
  unansweredCount: number;
  strongTopics: string[];
  weakTopics: string[];
  topicBreakdown: BreakdownStat[];
  difficultyBreakdown: BreakdownStat[];
  recommendations: string[];
  evaluations: QuestionEvaluation[];
}

export interface ActiveExamDraft {
  paperId: string;
  answers: Record<string, string>;
  markedForReview: string[];
  currentIndex: number;
  remainingSeconds: number;
  startedAt: string;
  updatedAt: string;
}

export type StudyMaterialType =
  | 'Chapter Summary'
  | 'Detailed Notes'
  | 'Short Revision Notes'
  | 'Important Questions'
  | 'Important Definitions'
  | 'Formula Sheet'
  | 'Flashcards'
  | 'Mind Map'
  | 'Revision Guide'
  | 'Glossary'
  | 'Chapter Question Bank'
  | 'Practice Worksheet'
  | 'Solved Examples'
  | 'Topic Explanations';

export interface FlashcardItem {
  id: string;
  front: string;
  back: string;
  hint?: string;
}

export interface StudyMaterialItem {
  id: string;
  type: StudyMaterialType;
  title: string;
  subject: string;
  academicLevel: string;
  topic: string;
  language: string;
  content: string;
  flashcards?: FlashcardItem[];
  createdAt: string;
}

export interface SavedItem {
  id: string;
  kind: 'answer' | 'study-material' | 'test-paper';
  title: string;
  subject: string;
  content: string;
  refId?: string;
  createdAt: string;
}

export interface HelperStoreState {
  version: number;
  theme: ThemeMode;
  profile: StudentProfile;
  conversations: Conversation[];
  testPapers: TestPaper[];
  examResults: ExamResult[];
  activeExamDraft: ActiveExamDraft | null;
  studyMaterials: StudyMaterialItem[];
  savedItems: SavedItem[];
}
