import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  answerKeys,
  auditLogs,
  evaluationResults,
  examinations,
  faculties,
  generatedMarksheets,
  omrSubmissions,
  omrTemplates,
  programs,
  recognizedAnswers,
  students,
} from './schema.ts';
import {
  DEFAULT_20Q_KEY,
  SEED_FACULTIES,
  SEED_PROGRAMS,
  SEED_STUDENTS,
  SEED_TEMPLATES,
} from '../data/demoSeed.ts';
import { evaluateAnswers, type RecognizedQuestionInput } from '../engine/evaluator.ts';

let seedingPromise: Promise<void> | null = null;

export async function ensureDatabaseSeeded(): Promise<void> {
  if (seedingPromise) {
    return seedingPromise;
  }

  seedingPromise = (async () => {
    try {
      const existingFaculties = await db.select({ id: faculties.id }).from(faculties).limit(1);
      if (existingFaculties.length > 0) {
        return;
      }

      const insertedFaculties = await db.insert(faculties).values(SEED_FACULTIES).returning();
      const facByCode = new Map(insertedFaculties.map((f) => [f.code, f]));

      const insertedPrograms = await db
        .insert(programs)
        .values(
          SEED_PROGRAMS.map((p) => ({
            facultyId: facByCode.get(p.facultyCode)!.id,
            code: p.code,
            name: p.name,
            totalSemesters: p.totalSemesters,
          }))
        )
        .returning();
      const progByCode = new Map(insertedPrograms.map((p) => [p.code, p]));

      const insertedTemplates = await db.insert(omrTemplates).values(SEED_TEMPLATES).returning();

      const insertedStudents = await db
        .insert(students)
        .values(
          SEED_STUDENTS.map((s) => ({
            rollNumber: s.rollNumber,
            registrationNumber: s.registrationNumber,
            fullName: s.fullName,
            email: s.email,
            facultyId: facByCode.get(s.facultyCode)!.id,
            programId: progByCode.get(s.programCode)!.id,
            semester: s.semester,
          }))
        )
        .returning();

      const insertedExams = await db
        .insert(examinations)
        .values([
          {
            examCode: 'RJU-CS401',
            title: 'Data Structures & Algorithms Mid-Term',
            academicYear: '2026-2027',
            facultyId: facByCode.get('FET')!.id,
            programId: progByCode.get('BTECH-CS')!.id,
            semester: 4,
            examDate: '2026-11-18',
            templateId: insertedTemplates[0].id,
            totalQuestions: 20,
            optionsCount: 4,
            marksPerCorrect: 2,
            negativeMarksPerWrong: 0.5,
            unansweredMarks: 0,
            multipleMarkPolicy: 'treat_as_wrong',
            passPercentage: 40,
            status: 'active',
          },
          {
            examCode: 'RJU-DS204',
            title: 'Probability & Statistical Inference',
            academicYear: '2026-2027',
            facultyId: facByCode.get('FAS')!.id,
            programId: progByCode.get('BSC-DS')!.id,
            semester: 2,
            examDate: '2026-11-24',
            templateId: insertedTemplates[0].id,
            totalQuestions: 20,
            optionsCount: 4,
            marksPerCorrect: 1,
            negativeMarksPerWrong: 0.25,
            unansweredMarks: 0,
            multipleMarkPolicy: 'zero_marks',
            passPercentage: 40,
            status: 'active',
          },
        ])
        .returning();

      const keyRows: Array<{ examinationId: number; questionNumber: number; correctOption: string }> = [];
      for (const exam of insertedExams) {
        for (let q = 1; q <= 20; q++) {
          keyRows.push({
            examinationId: exam.id,
            questionNumber: q,
            correctOption: DEFAULT_20Q_KEY[q],
          });
        }
      }
      await db.insert(answerKeys).values(keyRows);

      const patterns = [
        { studentIdx: 0, examIdx: 0, wrongQs: [4, 11], blankQs: [19] },
        { studentIdx: 1, examIdx: 0, wrongQs: [2, 7, 14, 18], blankQs: [10, 20] },
        { studentIdx: 3, examIdx: 1, wrongQs: [5, 10], blankQs: [15] },
      ];

      const options = ['A', 'B', 'C', 'D'];
      for (const p of patterns) {
        const stu = insertedStudents[p.studentIdx];
        const exam = insertedExams[p.examIdx];
        const recognized: RecognizedQuestionInput[] = [];

        for (let q = 1; q <= 20; q++) {
          if (p.blankQs.includes(q)) {
            recognized.push({ questionNumber: q, detectedOptions: [], classification: 'blank', confidence: 0.96 });
          } else if (p.wrongQs.includes(q)) {
            const wrongOpt = options.find((o) => o !== DEFAULT_20Q_KEY[q]) || 'D';
            recognized.push({ questionNumber: q, detectedOptions: [wrongOpt], classification: 'filled', confidence: 0.94 });
          } else {
            recognized.push({ questionNumber: q, detectedOptions: [DEFAULT_20Q_KEY[q]], classification: 'filled', confidence: 0.97 });
          }
        }

        const [sub] = await db
          .insert(omrSubmissions)
          .values({
            examinationId: exam.id,
            studentId: stu.id,
            scannedRollNumber: stu.rollNumber,
            scannedRegNumber: stu.registrationNumber,
            scannedStudentName: stu.fullName,
            originalFilename: `${exam.examCode}_${stu.rollNumber}.png`,
            fileFormat: 'png',
            imageDataUrl: '',
            overallConfidence: 0.96,
            status: 'evaluated',
          })
          .returning();

        await db.insert(recognizedAnswers).values(
          recognized.map((r) => ({
            submissionId: sub.id,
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
          }))
        );

        const summary = evaluateAnswers(recognized, DEFAULT_20Q_KEY, {
          totalQuestions: exam.totalQuestions,
          marksPerCorrect: exam.marksPerCorrect,
          negativeMarksPerWrong: exam.negativeMarksPerWrong,
          unansweredMarks: exam.unansweredMarks,
          multipleMarkPolicy: exam.multipleMarkPolicy as 'treat_as_wrong' | 'zero_marks' | 'flag_for_review',
          passPercentage: exam.passPercentage,
        });

        const [evalRow] = await db
          .insert(evaluationResults)
          .values({
            submissionId: sub.id,
            examinationId: exam.id,
            studentId: stu.id,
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
          })
          .returning();

        await db.insert(generatedMarksheets).values({
          evaluationId: evalRow.id,
          marksheetNumber: `MS-${exam.examCode}-${stu.rollNumber}-V1`,
          version: 1,
        });
      }

      await db.insert(auditLogs).values({
        actorEmail: 'system@rju.edu',
        action: 'SYSTEM_SEED_INITIALIZED',
        entityType: 'system',
        entityId: 'rju-omr',
        previousValue: null,
        newValue: { examinations: insertedExams.length, students: insertedStudents.length },
        reason: 'Initial university academic fixtures created',
      });
    } catch (error) {
      seedingPromise = null;
      console.error('Database seeding failed:', error);
      throw new Error('Failed to initialize university records.', { cause: error });
    }
  })();

  return seedingPromise;
}

export async function linkStudentIfEmailMatches(userId: number, email: string) {
  const matched = await db.select().from(students).where(eq(students.email, email)).limit(1);
  if (matched.length > 0) {
    return matched[0].id;
  }
  return null;
}
