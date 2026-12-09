export type UserRole = 'super_admin' | 'exam_admin' | 'examiner' | 'student';

export type MultipleMarkPolicy = 'treat_as_wrong' | 'zero_marks' | 'flag_for_review';

export type BubbleClassification = 'filled' | 'blank' | 'multiple' | 'uncertain';

export interface OmrLayoutConfig {
  aspectRatio: number;
  headerFraction: number;
  columns: number;
  questionsPerColumn: number;
  options: string[];
  minFillThreshold: number;
  ambiguityDelta: number;
  fiducialInset: number;
}

export interface FacultyDto {
  id: number;
  code: string;
  name: string;
}

export interface ProgramDto {
  id: number;
  facultyId: number;
  code: string;
  name: string;
  totalSemesters: number;
}

export interface StudentDto {
  id: number;
  rollNumber: string;
  registrationNumber: string;
  fullName: string;
  email: string | null;
  facultyId: number;
  programId: number;
  semester: number;
  facultyName?: string;
  programName?: string;
}

export interface UserDto {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  studentId: number | null;
  isActive: boolean;
  createdAt: string;
}

export interface OmrTemplateDto {
  id: number;
  name: string;
  totalQuestions: number;
  optionsCount: number;
  columnsCount: number;
  layoutConfig: OmrLayoutConfig;
}

export interface ExaminationDto {
  id: number;
  examCode: string;
  title: string;
  academicYear: string;
  facultyId: number;
  programId: number;
  facultyName?: string;
  programName?: string;
  semester: number;
  examDate: string;
  templateId: number;
  totalQuestions: number;
  optionsCount: number;
  marksPerCorrect: number;
  negativeMarksPerWrong: number;
  unansweredMarks: number;
  multipleMarkPolicy: MultipleMarkPolicy;
  passPercentage: number;
  status: 'draft' | 'active' | 'completed';
  answerKeyCount?: number;
}

export interface RecognizedAnswerDto {
  questionNumber: number;
  detectedOptions: string[];
  fillScores: Record<string, number>;
  confidence: number;
  classification: BubbleClassification;
  manualOverrideOption: string | null;
  isOverridden: boolean;
}

export interface OmrSubmissionDto {
  id: number;
  examinationId: number;
  studentId: number | null;
  scannedRollNumber: string;
  scannedRegNumber: string;
  scannedStudentName: string;
  originalFilename: string;
  fileFormat: string;
  imageDataUrl: string;
  alignedPreviewUrl: string | null;
  overallConfidence: number;
  status: 'processing' | 'needs_review' | 'verified' | 'evaluated' | 'rejected';
  createdAt: string;
  recognizedAnswers: RecognizedAnswerDto[];
}

export interface QuestionEvaluationDetail {
  questionNumber: number;
  selectedOption: string | null; // 'A'..'E', 'MULTI', or null
  correctOption: string | null;
  classification: BubbleClassification;
  isOverridden: boolean;
  outcome: 'correct' | 'wrong' | 'unanswered' | 'multiple_marked';
  marksAwarded: number;
  confidence: number;
}

export interface EvaluationResultDto {
  id: number;
  submissionId: number;
  examinationId: number;
  examCode: string;
  examTitle: string;
  academicYear: string;
  examDate: string;
  semester: number;
  facultyName: string;
  programName: string;
  studentId: number;
  studentName: string;
  rollNumber: string;
  registrationNumber: string;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  multipleMarkedCount: number;
  marksBeforeNegative: number;
  negativeMarks: number;
  finalMarks: number;
  maxMarks: number;
  percentage: number;
  resultStatus: 'PASS' | 'FAIL';
  finalizedAt: string;
  marksheetNumber?: string;
  marksheetVersion?: number;
  questionBreakdown?: QuestionEvaluationDetail[];
}

export interface AuditLogDto {
  id: number;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  previousValue: Record<string, unknown> | null;
  newValue: Record<string, unknown> | null;
  reason: string;
  createdAt: string;
}
