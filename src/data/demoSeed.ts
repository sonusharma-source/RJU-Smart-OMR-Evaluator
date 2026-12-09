import { DEFAULT_TEMPLATE_LAYOUT } from '../engine/omrVision.ts';
import { evaluateAnswers, type RecognizedQuestionInput } from '../engine/evaluator.ts';
import type {
  AuditLogDto,
  EvaluationResultDto,
  ExaminationDto,
  FacultyDto,
  OmrSubmissionDto,
  OmrTemplateDto,
  ProgramDto,
  StudentDto,
  UserDto,
} from '../types/omr.ts';

export const SEED_FACULTIES: Omit<FacultyDto, 'id'>[] = [
  { code: 'FET', name: 'Faculty of Engineering & Technology' },
  { code: 'FMS', name: 'Faculty of Management Studies' },
  { code: 'FAS', name: 'Faculty of Applied Sciences' },
];

export const SEED_PROGRAMS: Array<{ facultyCode: string; code: string; name: string; totalSemesters: number }> = [
  { facultyCode: 'FET', code: 'BTECH-CS', name: 'B.Tech Computer Science & Engineering', totalSemesters: 8 },
  { facultyCode: 'FET', code: 'BCA', name: 'Bachelor of Computer Applications', totalSemesters: 6 },
  { facultyCode: 'FMS', code: 'BBA', name: 'Bachelor of Business Administration', totalSemesters: 6 },
  { facultyCode: 'FAS', code: 'BSC-DS', name: 'B.Sc Data Science & Analytics', totalSemesters: 6 },
];

export const SEED_TEMPLATES: Omit<OmrTemplateDto, 'id'>[] = [
  {
    name: 'RJU Standard 20-Question Sheet (4 Options)',
    totalQuestions: 20,
    optionsCount: 4,
    columnsCount: 2,
    layoutConfig: { ...DEFAULT_TEMPLATE_LAYOUT, columns: 2, questionsPerColumn: 10 },
  },
  {
    name: 'RJU University 100-Question Sheet (4 Options)',
    totalQuestions: 100,
    optionsCount: 4,
    columnsCount: 4,
    layoutConfig: { ...DEFAULT_TEMPLATE_LAYOUT, columns: 4, questionsPerColumn: 25 },
  },
];

export const SEED_STUDENTS: Array<{
  rollNumber: string;
  registrationNumber: string;
  fullName: string;
  email: string;
  facultyCode: string;
  programCode: string;
  semester: number;
}> = [
  {
    rollNumber: '240101',
    registrationNumber: 'RJU-REG-2024-0101',
    fullName: 'Aarav Sharma',
    email: 'aarav.sharma@rju.edu',
    facultyCode: 'FET',
    programCode: 'BTECH-CS',
    semester: 4,
  },
  {
    rollNumber: '240102',
    registrationNumber: 'RJU-REG-2024-0102',
    fullName: 'Priya Nair',
    email: 'priya.nair@rju.edu',
    facultyCode: 'FET',
    programCode: 'BTECH-CS',
    semester: 4,
  },
  {
    rollNumber: '240103',
    registrationNumber: 'RJU-REG-2024-0103',
    fullName: 'Rohan Kulkarni',
    email: 'rohan.kulkarni@rju.edu',
    facultyCode: 'FET',
    programCode: 'BCA',
    semester: 4,
  },
  {
    rollNumber: '240104',
    registrationNumber: 'RJU-REG-2024-0104',
    fullName: 'Meera Deshmukh',
    email: 'meera.deshmukh@rju.edu',
    facultyCode: 'FAS',
    programCode: 'BSC-DS',
    semester: 2,
  },
  {
    rollNumber: '240105',
    registrationNumber: 'RJU-REG-2024-0105',
    fullName: 'Siddharth Verma',
    email: 'siddharth.verma@rju.edu',
    facultyCode: 'FMS',
    programCode: 'BBA',
    semester: 2,
  },
  {
    rollNumber: '240106',
    registrationNumber: 'RJU-REG-2024-0106',
    fullName: 'Ananya Iyer',
    email: 'ananya.iyer@rju.edu',
    facultyCode: 'FET',
    programCode: 'BTECH-CS',
    semester: 4,
  },
];

export const DEFAULT_20Q_KEY: Record<number, string> = {
  1: 'A', 2: 'B', 3: 'C', 4: 'D', 5: 'A',
  6: 'C', 7: 'B', 8: 'D', 9: 'A', 10: 'B',
  11: 'D', 12: 'C', 13: 'A', 14: 'B', 15: 'D',
  16: 'C', 17: 'A', 18: 'D', 19: 'B', 20: 'C',
};

export function createSandboxDataset() {
  const faculties: FacultyDto[] = SEED_FACULTIES.map((f, i) => ({ id: i + 1, ...f }));
  const facultyByCode = new Map(faculties.map((f) => [f.code, f]));

  const programs: ProgramDto[] = SEED_PROGRAMS.map((p, i) => ({
    id: i + 1,
    facultyId: facultyByCode.get(p.facultyCode)!.id,
    code: p.code,
    name: p.name,
    totalSemesters: p.totalSemesters,
  }));
  const programByCode = new Map(programs.map((p) => [p.code, p]));

  const templates: OmrTemplateDto[] = SEED_TEMPLATES.map((t, i) => ({ id: i + 1, ...t }));

  const students: StudentDto[] = SEED_STUDENTS.map((s, i) => {
    const fac = facultyByCode.get(s.facultyCode)!;
    const prog = programByCode.get(s.programCode)!;
    return {
      id: i + 1,
      rollNumber: s.rollNumber,
      registrationNumber: s.registrationNumber,
      fullName: s.fullName,
      email: s.email,
      facultyId: fac.id,
      programId: prog.id,
      semester: s.semester,
      facultyName: fac.name,
      programName: prog.name,
    };
  });

  const examinations: ExaminationDto[] = [
    {
      id: 1,
      examCode: 'RJU-CS401',
      title: 'Data Structures & Algorithms Mid-Term',
      academicYear: '2026-2027',
      facultyId: 1,
      programId: 1,
      facultyName: faculties[0].name,
      programName: programs[0].name,
      semester: 4,
      examDate: '2026-11-18',
      templateId: 1,
      totalQuestions: 20,
      optionsCount: 4,
      marksPerCorrect: 2,
      negativeMarksPerWrong: 0.5,
      unansweredMarks: 0,
      multipleMarkPolicy: 'treat_as_wrong',
      passPercentage: 40,
      status: 'active',
      answerKeyCount: 20,
    },
    {
      id: 2,
      examCode: 'RJU-DS204',
      title: 'Probability & Statistical Inference',
      academicYear: '2026-2027',
      facultyId: 3,
      programId: 4,
      facultyName: faculties[2].name,
      programName: programs[3].name,
      semester: 2,
      examDate: '2026-11-24',
      templateId: 1,
      totalQuestions: 20,
      optionsCount: 4,
      marksPerCorrect: 1,
      negativeMarksPerWrong: 0.25,
      unansweredMarks: 0,
      multipleMarkPolicy: 'zero_marks',
      passPercentage: 40,
      status: 'active',
      answerKeyCount: 20,
    },
  ];

  const answerKeys: Record<number, Record<number, string>> = {
    1: { ...DEFAULT_20Q_KEY },
    2: { ...DEFAULT_20Q_KEY },
  };

  const patterns: Array<{ studentIdx: number; examId: number; wrongQs: number[]; blankQs: number[]; multiQs: number[] }> = [
    { studentIdx: 0, examId: 1, wrongQs: [4, 11], blankQs: [19], multiQs: [] },
    { studentIdx: 1, examId: 1, wrongQs: [2, 7, 14, 18], blankQs: [10, 20], multiQs: [] },
    { studentIdx: 2, examId: 1, wrongQs: [1, 3, 5, 6, 8, 9, 12, 13, 15, 16, 17], blankQs: [18, 19, 20], multiQs: [] },
    { studentIdx: 3, examId: 2, wrongQs: [5, 10], blankQs: [15], multiQs: [8] },
  ];

  const submissions: OmrSubmissionDto[] = [];
  const results: EvaluationResultDto[] = [];

  patterns.forEach((p, idx) => {
    const stu = students[p.studentIdx];
    const exam = examinations.find((e) => e.id === p.examId)!;
    const key = answerKeys[exam.id];
    const recognized: RecognizedQuestionInput[] = [];
    const options = ['A', 'B', 'C', 'D'];

    for (let q = 1; q <= exam.totalQuestions; q++) {
      if (p.multiQs.includes(q)) {
        recognized.push({
          questionNumber: q,
          detectedOptions: ['A', 'B'],
          classification: 'multiple',
          confidence: 0.72,
        });
      } else if (p.blankQs.includes(q)) {
        recognized.push({
          questionNumber: q,
          detectedOptions: [],
          classification: 'blank',
          confidence: 0.96,
        });
      } else if (p.wrongQs.includes(q)) {
        const wrongOpt = options.find((o) => o !== key[q]) || 'D';
        recognized.push({
          questionNumber: q,
          detectedOptions: [wrongOpt],
          classification: 'filled',
          confidence: 0.94,
        });
      } else {
        recognized.push({
          questionNumber: q,
          detectedOptions: [key[q]],
          classification: 'filled',
          confidence: 0.97,
        });
      }
    }

    const summary = evaluateAnswers(recognized, key, {
      totalQuestions: exam.totalQuestions,
      marksPerCorrect: exam.marksPerCorrect,
      negativeMarksPerWrong: exam.negativeMarksPerWrong,
      unansweredMarks: exam.unansweredMarks,
      multipleMarkPolicy: exam.multipleMarkPolicy,
      passPercentage: exam.passPercentage,
    });

    const subId = idx + 1;
    submissions.push({
      id: subId,
      examinationId: exam.id,
      studentId: stu.id,
      scannedRollNumber: stu.rollNumber,
      scannedRegNumber: stu.registrationNumber,
      scannedStudentName: stu.fullName,
      originalFilename: `${exam.examCode}_${stu.rollNumber}.png`,
      fileFormat: 'png',
      imageDataUrl: '',
      alignedPreviewUrl: null,
      overallConfidence: 0.95,
      status: 'evaluated',
      createdAt: '2026-12-01T09:15:00.000Z',
      recognizedAnswers: recognized.map((r) => ({
        questionNumber: r.questionNumber,
        detectedOptions: r.detectedOptions,
        fillScores: {
          A: r.detectedOptions.includes('A') ? 0.88 : 0.04,
          B: r.detectedOptions.includes('B') ? 0.88 : 0.04,
          C: r.detectedOptions.includes('C') ? 0.88 : 0.04,
          D: r.detectedOptions.includes('D') ? 0.88 : 0.04,
        },
        confidence: r.confidence,
        classification: r.classification,
        manualOverrideOption: null,
        isOverridden: false,
      })),
    });

    results.push({
      id: idx + 1,
      submissionId: subId,
      examinationId: exam.id,
      examCode: exam.examCode,
      examTitle: exam.title,
      academicYear: exam.academicYear,
      examDate: exam.examDate,
      semester: exam.semester,
      facultyName: exam.facultyName || '',
      programName: exam.programName || '',
      studentId: stu.id,
      studentName: stu.fullName,
      rollNumber: stu.rollNumber,
      registrationNumber: stu.registrationNumber,
      totalQuestions: summary.totalQuestions,
      correctCount: summary.correctCount,
      wrongCount: summary.wrongCount,
      unansweredCount: summary.unansweredCount,
      multipleMarkedCount: summary.multipleMarkedCount,
      marksBeforeNegative: summary.marksBeforeNegative,
      negativeMarks: summary.negativeMarks,
      finalMarks: summary.finalMarks,
      maxMarks: summary.maxMarks,
      percentage: summary.percentage,
      resultStatus: summary.resultStatus,
      finalizedAt: '2026-12-01T09:20:00.000Z',
      marksheetNumber: `MS-${exam.examCode}-${stu.rollNumber}-V1`,
      marksheetVersion: 1,
      questionBreakdown: summary.questionBreakdown,
    });
  });

  // Add one pending submission needing manual review
  submissions.push({
    id: 5,
    examinationId: 1,
    studentId: students[5].id,
    scannedRollNumber: students[5].rollNumber,
    scannedRegNumber: students[5].registrationNumber,
    scannedStudentName: students[5].fullName,
    originalFilename: 'RJU-CS401_240106_scan.png',
    fileFormat: 'png',
    imageDataUrl: '',
    alignedPreviewUrl: null,
    overallConfidence: 0.82,
    status: 'needs_review',
    createdAt: '2026-12-02T11:10:00.000Z',
    recognizedAnswers: Array.from({ length: 20 }, (_, i) => {
      const q = i + 1;
      if (q === 6) {
        return {
          questionNumber: q,
          detectedOptions: ['B', 'C'],
          fillScores: { A: 0.05, B: 0.61, C: 0.78, D: 0.04 },
          confidence: 0.72,
          classification: 'multiple',
          manualOverrideOption: null,
          isOverridden: false,
        };
      }
      if (q === 14) {
        return {
          questionNumber: q,
          detectedOptions: ['B'],
          fillScores: { A: 0.08, B: 0.36, C: 0.24, D: 0.03 },
          confidence: 0.58,
          classification: 'uncertain',
          manualOverrideOption: null,
          isOverridden: false,
        };
      }
      const keyOpt = DEFAULT_20Q_KEY[q];
      return {
        questionNumber: q,
        detectedOptions: [keyOpt],
        fillScores: {
          A: keyOpt === 'A' ? 0.89 : 0.04,
          B: keyOpt === 'B' ? 0.89 : 0.04,
          C: keyOpt === 'C' ? 0.89 : 0.04,
          D: keyOpt === 'D' ? 0.89 : 0.04,
        },
        confidence: 0.96,
        classification: 'filled',
        manualOverrideOption: null,
        isOverridden: false,
      };
    }),
  });

  const users: UserDto[] = [
    {
      id: 1,
      uid: 'demo-super-admin',
      email: 'sonuvishwakarmaa29@gmail.com',
      fullName: 'Controller of Examinations',
      role: 'super_admin',
      studentId: null,
      isActive: true,
      createdAt: '2026-11-01T08:00:00.000Z',
    },
    {
      id: 2,
      uid: 'demo-exam-admin',
      email: 'exam.office@rju.edu',
      fullName: 'Dr. Kavita Rao (Exam Admin)',
      role: 'exam_admin',
      studentId: null,
      isActive: true,
      createdAt: '2026-11-05T08:00:00.000Z',
    },
    {
      id: 3,
      uid: 'demo-examiner',
      email: 'examiner.cs@rju.edu',
      fullName: 'Prof. Vikram Joshi',
      role: 'examiner',
      studentId: null,
      isActive: true,
      createdAt: '2026-11-10T08:00:00.000Z',
    },
    {
      id: 4,
      uid: 'demo-student',
      email: 'aarav.sharma@rju.edu',
      fullName: 'Aarav Sharma',
      role: 'student',
      studentId: 1,
      isActive: true,
      createdAt: '2026-11-12T08:00:00.000Z',
    },
  ];

  const auditLogs: AuditLogDto[] = [
    {
      id: 1,
      actorEmail: 'sonuvishwakarmaa29@gmail.com',
      action: 'ANSWER_KEY_PUBLISHED',
      entityType: 'examination',
      entityId: 'RJU-CS401',
      previousValue: null,
      newValue: { totalQuestions: 20, marksPerCorrect: 2, negativeMarksPerWrong: 0.5 },
      reason: 'Official key approved by Examination Board',
      createdAt: '2026-11-18T14:00:00.000Z',
    },
    {
      id: 2,
      actorEmail: 'exam.office@rju.edu',
      action: 'RESULT_FINALIZED',
      entityType: 'evaluation_result',
      entityId: 'RJU-CS401-240101',
      previousValue: null,
      newValue: { finalMarks: 33, maxMarks: 40, percentage: 82.5, status: 'PASS' },
      reason: 'Automated OMR evaluation verified',
      createdAt: '2026-12-01T09:20:00.000Z',
    },
  ];

  return {
    faculties,
    programs,
    templates,
    students,
    examinations,
    answerKeys,
    submissions,
    results,
    users,
    auditLogs,
  };
}
