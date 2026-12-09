import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { Jimp } from 'jimp';
import { desc, eq, or } from 'drizzle-orm';
import { db } from './src/db/index.ts';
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
  users,
} from './src/db/schema.ts';
import { ensureDatabaseSeeded, linkStudentIfEmailMatches } from './src/db/seed.ts';
import { evaluateAnswers } from './src/engine/evaluator.ts';
import { DEFAULT_TEMPLATE_LAYOUT, processOmrPixels } from './src/engine/omrVision.ts';
import { generateMarksheetPdf, generateMarksheetsZip } from './src/engine/pdfMarksheet.ts';
import { requireAuth, requireRoles, type AuthRequest } from './src/middleware/auth.ts';
import type { BubbleClassification, EvaluationResultDto, UserRole } from './src/types/omr.ts';

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '25mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: string; cause?: { code?: string } };
  return err.code === '23505' || err.cause?.code === '23505';
}

function loadSealBytes(): Uint8Array | null {
  try {
    const baseDir = path.resolve(process.cwd(), 'src', 'assets', 'images');
    const filePath = path.resolve(baseDir, 'rju_university_seal_1796480797446.jpg');
    if (filePath.startsWith(baseDir + path.sep) && fs.existsSync(filePath)) {
      return new Uint8Array(fs.readFileSync(filePath));
    }
  } catch {
    // Fallback to vector crest in PDF generator
  }
  return null;
}

async function loadBootstrapPayload(authUser: NonNullable<AuthRequest['dbUser']>) {
  await ensureDatabaseSeeded();

  const [
    facultyRows,
    programRows,
    templateRows,
    studentRows,
    examRows,
    keyRows,
    submissionRows,
    recognizedRows,
    evalRows,
    marksheetRows,
  ] = await Promise.all([
    db.select().from(faculties).orderBy(faculties.id),
    db.select().from(programs).orderBy(programs.id),
    db.select().from(omrTemplates).orderBy(omrTemplates.id),
    db.select().from(students).orderBy(students.rollNumber),
    db.select().from(examinations).orderBy(desc(examinations.id)),
    db.select().from(answerKeys),
    db.select().from(omrSubmissions).orderBy(desc(omrSubmissions.id)),
    db.select().from(recognizedAnswers),
    db.select().from(evaluationResults).orderBy(desc(evaluationResults.finalizedAt)),
    db.select().from(generatedMarksheets).orderBy(desc(generatedMarksheets.version)),
  ]);

  const facultyById = new Map(facultyRows.map((f) => [f.id, f]));
  const programById = new Map(programRows.map((p) => [p.id, p]));
  const studentById = new Map(studentRows.map((s) => [s.id, s]));
  const examById = new Map(examRows.map((e) => [e.id, e]));

  const keysByExam: Record<number, Record<number, string>> = {};
  for (const k of keyRows) {
    if (!keysByExam[k.examinationId]) keysByExam[k.examinationId] = {};
    keysByExam[k.examinationId][k.questionNumber] = k.correctOption;
  }

  const recognizedBySub = new Map<number, typeof recognizedRows>();
  for (const r of recognizedRows) {
    const arr = recognizedBySub.get(r.submissionId) ?? [];
    arr.push(r);
    recognizedBySub.set(r.submissionId, arr);
  }

  const latestMarksheetByEval = new Map<number, (typeof marksheetRows)[0]>();
  for (const m of marksheetRows) {
    if (!latestMarksheetByEval.has(m.evaluationId)) {
      latestMarksheetByEval.set(m.evaluationId, m);
    }
  }

  const formattedStudents = studentRows.map((s) => ({
    ...s,
    facultyName: facultyById.get(s.facultyId)?.name || '',
    programName: programById.get(s.programId)?.name || '',
  }));

  const formattedExams = examRows.map((e) => ({
    ...e,
    facultyName: facultyById.get(e.facultyId)?.name || '',
    programName: programById.get(e.programId)?.name || '',
    answerKeyCount: Object.keys(keysByExam[e.id] || {}).length,
  }));

  const isStudentRole = authUser.role === 'student';
  let linkedStudentId = authUser.studentId;
  if (isStudentRole && !linkedStudentId) {
    linkedStudentId = await linkStudentIfEmailMatches(authUser.id, authUser.email);
  }

  const formattedResults: EvaluationResultDto[] = evalRows
    .filter((ev) => !isStudentRole || (linkedStudentId !== null && ev.studentId === linkedStudentId))
    .map((ev) => {
      const exam = examById.get(ev.examinationId);
      const stu = studentById.get(ev.studentId);
      const ms = latestMarksheetByEval.get(ev.id);
      const subRec = (recognizedBySub.get(ev.submissionId) ?? []).sort(
        (a, b) => a.questionNumber - b.questionNumber
      );
      const examKey = keysByExam[ev.examinationId] ?? {};
      const breakdown = exam
        ? evaluateAnswers(
            subRec.map((r) => ({ ...r, classification: r.classification as BubbleClassification })),
            examKey,
            {
              totalQuestions: exam.totalQuestions,
              marksPerCorrect: exam.marksPerCorrect,
              negativeMarksPerWrong: exam.negativeMarksPerWrong,
              unansweredMarks: exam.unansweredMarks,
              multipleMarkPolicy: exam.multipleMarkPolicy as 'treat_as_wrong' | 'zero_marks' | 'flag_for_review',
              passPercentage: exam.passPercentage,
            }
          ).questionBreakdown
        : [];

      return {
        id: ev.id,
        submissionId: ev.submissionId,
        examinationId: ev.examinationId,
        examCode: exam?.examCode || '',
        examTitle: exam?.title || '',
        academicYear: exam?.academicYear || '',
        examDate: exam?.examDate || '',
        semester: exam?.semester || 1,
        facultyName: exam ? facultyById.get(exam.facultyId)?.name || '' : '',
        programName: exam ? programById.get(exam.programId)?.name || '' : '',
        studentId: ev.studentId,
        studentName: stu?.fullName || 'Unknown',
        rollNumber: stu?.rollNumber || '',
        registrationNumber: stu?.registrationNumber || '',
        totalQuestions: ev.totalQuestions,
        correctCount: ev.correctCount,
        wrongCount: ev.wrongCount,
        unansweredCount: ev.unansweredCount,
        multipleMarkedCount: ev.multipleMarkedCount,
        marksBeforeNegative: ev.marksBeforeNegative,
        negativeMarks: ev.negativeMarks,
        finalMarks: ev.finalMarks,
        maxMarks: ev.maxMarks,
        percentage: ev.percentage,
        resultStatus: ev.resultStatus as 'PASS' | 'FAIL',
        finalizedAt: ev.finalizedAt.toISOString(),
        marksheetNumber: ms?.marksheetNumber,
        marksheetVersion: ms?.version,
        questionBreakdown: breakdown,
      };
    });

  const formattedSubmissions = isStudentRole
    ? []
    : submissionRows.map((sub) => ({
        ...sub,
        createdAt: sub.createdAt.toISOString(),
        recognizedAnswers: (recognizedBySub.get(sub.id) ?? []).sort(
          (a, b) => a.questionNumber - b.questionNumber
        ),
      }));

  let adminUsers: Array<Record<string, unknown>> = [];
  let recentAudits: Array<Record<string, unknown>> = [];

  if (authUser.role === 'super_admin' || authUser.role === 'exam_admin') {
    const [uRows, aRows] = await Promise.all([
      db.select().from(users).orderBy(users.id),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(60),
    ]);
    adminUsers = uRows.map((u) => ({ ...u, createdAt: u.createdAt.toISOString() }));
    recentAudits = aRows.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() }));
  }

  return {
    currentUser: { ...authUser, studentId: linkedStudentId },
    faculties: facultyRows,
    programs: programRows,
    templates: templateRows,
    students: isStudentRole ? formattedStudents.filter((s) => s.id === linkedStudentId) : formattedStudents,
    examinations: formattedExams,
    answerKeys: isStudentRole ? {} : keysByExam,
    submissions: formattedSubmissions,
    results: formattedResults,
    users: adminUsers,
    auditLogs: recentAudits,
  };
}

app.get('/api/bootstrap', requireAuth, async (req: AuthRequest, res) => {
  try {
    const payload = await loadBootstrapPayload(req.dbUser!);
    res.json(payload);
  } catch (error: unknown) {
    console.error('Bootstrap error:', error);
    res.status(500).json({ error: 'Unable to load university workspace data.' });
  }
});

app.post('/api/examinations', requireAuth, requireRoles('super_admin', 'exam_admin'), async (req: AuthRequest, res) => {
  try {
    const body = req.body;
    if (!body?.examCode || !body?.title || !body?.facultyId || !body?.programId || !body?.templateId) {
      res.status(400).json({ error: 'Missing required examination fields.' });
      return;
    }

    const totalQuestions = Number(body.totalQuestions);
    const marksPerCorrect = Number(body.marksPerCorrect);
    const negativeMarksPerWrong = Number(body.negativeMarksPerWrong ?? 0);
    if (!Number.isFinite(totalQuestions) || totalQuestions <= 0 || totalQuestions > 200) {
      res.status(400).json({ error: 'Total questions must be between 1 and 200.' });
      return;
    }
    if (!Number.isFinite(marksPerCorrect) || marksPerCorrect <= 0) {
      res.status(400).json({ error: 'Marks per correct answer must be positive.' });
      return;
    }
    if (!Number.isFinite(negativeMarksPerWrong) || negativeMarksPerWrong < 0) {
      res.status(400).json({ error: 'Negative marking cannot be negative.' });
      return;
    }

    const normalizedExamCode = String(body.examCode).trim().toUpperCase();
    const existingExam = await db
      .select({ id: examinations.id })
      .from(examinations)
      .where(eq(examinations.examCode, normalizedExamCode))
      .limit(1);

    if (existingExam.length > 0) {
      res.status(409).json({
        error: `Examination code "${normalizedExamCode}" already exists. Please use a unique exam code.`,
      });
      return;
    }

    const [created] = await db
      .insert(examinations)
      .values({
        examCode: normalizedExamCode,
        title: String(body.title).trim(),
        academicYear: String(body.academicYear || '2026-2027').trim(),
        facultyId: Number(body.facultyId),
        programId: Number(body.programId),
        semester: Number(body.semester || 1),
        examDate: String(body.examDate || new Date().toISOString().slice(0, 10)),
        templateId: Number(body.templateId),
        totalQuestions,
        optionsCount: Number(body.optionsCount || 4),
        marksPerCorrect,
        negativeMarksPerWrong,
        unansweredMarks: Number(body.unansweredMarks || 0),
        multipleMarkPolicy: String(body.multipleMarkPolicy || 'treat_as_wrong'),
        passPercentage: Number(body.passPercentage || 40),
        status: 'active',
        createdBy: req.dbUser!.id,
      })
      .returning();

    await db.insert(auditLogs).values({
      actorUserId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      action: 'EXAMINATION_CREATED',
      entityType: 'examination',
      entityId: created.examCode,
      previousValue: null,
      newValue: { title: created.title, totalQuestions: created.totalQuestions },
      reason: 'Created by examination administrator',
    });

    res.status(201).json(created);
  } catch (error) {
    if (isUniqueViolation(error)) {
      res.status(409).json({
        error: 'An examination with this code already exists. Please enter a unique exam code.',
      });
      return;
    }
    console.error('Create exam failed:', error);
    res.status(500).json({ error: 'Failed to create examination.' });
  }
});

app.put('/api/examinations/:id/answer-key', requireAuth, requireRoles('super_admin', 'exam_admin'), async (req: AuthRequest, res) => {
  try {
    const examId = Number(req.params.id);
    const answers = req.body?.answers as Record<string, string> | undefined;
    if (!Number.isInteger(examId) || !answers || typeof answers !== 'object') {
      res.status(400).json({ error: 'Invalid examination or answer key payload.' });
      return;
    }

    const [exam] = await db.select().from(examinations).where(eq(examinations.id, examId)).limit(1);
    if (!exam) {
      res.status(404).json({ error: 'Examination not found.' });
      return;
    }

    const entries = Object.entries(answers)
      .map(([q, opt]) => ({
        examinationId: examId,
        questionNumber: Number(q),
        correctOption: String(opt).trim().toUpperCase(),
      }))
      .filter((e) => e.questionNumber >= 1 && e.questionNumber <= exam.totalQuestions && /^[A-E]$/.test(e.correctOption));

    if (entries.length === 0) {
      res.status(400).json({ error: 'Provide at least one valid answer key entry.' });
      return;
    }

    for (const entry of entries) {
      await db
        .insert(answerKeys)
        .values(entry)
        .onConflictDoUpdate({
          target: [answerKeys.examinationId, answerKeys.questionNumber],
          set: { correctOption: entry.correctOption, updatedAt: new Date() },
        });
    }

    await db.insert(auditLogs).values({
      actorUserId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      action: 'ANSWER_KEY_UPDATED',
      entityType: 'examination',
      entityId: exam.examCode,
      previousValue: null,
      newValue: { updatedCount: entries.length },
      reason: 'Answer key saved via management console',
    });

    res.json({ updatedCount: entries.length });
  } catch (error) {
    console.error('Answer key save failed:', error);
    res.status(500).json({ error: 'Failed to save answer key.' });
  }
});

app.post('/api/omr/scan', requireAuth, requireRoles('super_admin', 'exam_admin'), upload.single('sheet'), async (req: AuthRequest, res) => {
  try {
    const examinationId = Number(req.body?.examinationId);
    if (!Number.isInteger(examinationId)) {
      res.status(400).json({ error: 'Valid examinationId is required.' });
      return;
    }

    const [exam] = await db.select().from(examinations).where(eq(examinations.id, examinationId)).limit(1);
    if (!exam) {
      res.status(404).json({ error: 'Examination not found.' });
      return;
    }

    const [tpl] = await db.select().from(omrTemplates).where(eq(omrTemplates.id, exam.templateId)).limit(1);
    const layout = tpl?.layoutConfig ?? DEFAULT_TEMPLATE_LAYOUT;

    let imgBuffer: Buffer | null = null;
    let filename = String(req.body?.filename || 'scanned_sheet.png');
    let imageDataUrl = String(req.body?.imageDataUrl || '');

    if (req.file) {
      imgBuffer = req.file.buffer;
      filename = req.file.originalname;
      imageDataUrl = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
    } else if (imageDataUrl.startsWith('data:image/')) {
      const base64Part = imageDataUrl.split(',')[1];
      if (!base64Part) {
        res.status(400).json({ error: 'Invalid base64 image data.' });
        return;
      }
      imgBuffer = Buffer.from(base64Part, 'base64');
    } else {
      res.status(400).json({ error: 'Please upload a JPG or PNG OMR sheet image.' });
      return;
    }

    const jimpImage = await Jimp.read(imgBuffer);
    const { data, width, height } = jimpImage.bitmap;

    const scanResult = processOmrPixels(
      new Uint8Array(data),
      width,
      height,
      exam.totalQuestions,
      layout
    );

    const rollOverride = req.body?.scannedRollNumber ? String(req.body.scannedRollNumber).trim() : '';
    const finalRoll = rollOverride || scanResult.scannedRollNumber;

    const [matchedStudent] = await db
      .select()
      .from(students)
      .where(eq(students.rollNumber, finalRoll))
      .limit(1);

    const status = scanResult.needsReviewCount > 0 || !matchedStudent ? 'needs_review' : 'verified';

    const [submission] = await db
      .insert(omrSubmissions)
      .values({
        examinationId,
        studentId: matchedStudent?.id ?? null,
        scannedRollNumber: finalRoll,
        scannedRegNumber: matchedStudent?.registrationNumber ?? String(req.body?.scannedRegNumber || ''),
        scannedStudentName: matchedStudent?.fullName ?? String(req.body?.scannedStudentName || ''),
        originalFilename: filename,
        fileFormat: path.extname(filename).replace('.', '') || 'png',
        imageDataUrl: imageDataUrl.slice(0, 1_500_000),
        overallConfidence: scanResult.overallConfidence,
        status,
        uploadedBy: req.dbUser!.id,
      })
      .returning();

    await db.insert(recognizedAnswers).values(
      scanResult.recognizedAnswers.map((r) => ({
        submissionId: submission.id,
        questionNumber: r.questionNumber,
        detectedOptions: r.detectedOptions,
        fillScores: r.fillScores,
        confidence: r.confidence,
        classification: r.classification,
        manualOverrideOption: null,
        isOverridden: false,
      }))
    );

    res.status(201).json({
      submission: {
        ...submission,
        createdAt: submission.createdAt.toISOString(),
        recognizedAnswers: scanResult.recognizedAnswers,
      },
      diagnostics: {
        boundaryDetected: scanResult.boundaryDetected,
        alignmentMode: scanResult.alignmentMode,
        otsuThreshold: scanResult.otsuThreshold,
        needsReviewCount: scanResult.needsReviewCount,
      },
    });
  } catch (error) {
    console.error('OMR scan failed:', error);
    res.status(500).json({ error: 'OMR image processing failed. Verify image format and clarity.' });
  }
});

app.put('/api/omr/submissions/:id/verify', requireAuth, requireRoles('super_admin', 'exam_admin', 'examiner'), async (req: AuthRequest, res) => {
  try {
    const submissionId = Number(req.params.id);
    if (!Number.isInteger(submissionId)) {
      res.status(400).json({ error: 'Invalid submission ID.' });
      return;
    }

    const [sub] = await db.select().from(omrSubmissions).where(eq(omrSubmissions.id, submissionId)).limit(1);
    if (!sub) {
      res.status(404).json({ error: 'OMR submission not found.' });
      return;
    }

    const [exam] = await db.select().from(examinations).where(eq(examinations.id, sub.examinationId)).limit(1);
    if (!exam) {
      res.status(404).json({ error: 'Parent examination not found.' });
      return;
    }

    const studentId = Number(req.body?.studentId ?? sub.studentId);
    if (!Number.isInteger(studentId)) {
      res.status(400).json({ error: 'Please select or match a valid student record before finalizing.' });
      return;
    }

    const [student] = await db.select().from(students).where(eq(students.id, studentId)).limit(1);
    if (!student) {
      res.status(404).json({ error: 'Matched student record not found.' });
      return;
    }

    const overrides = (req.body?.overrides || {}) as Record<string, string>;

    // Apply per-question overrides cleanly
    const currentRecs = await db
      .select()
      .from(recognizedAnswers)
      .where(eq(recognizedAnswers.submissionId, submissionId));

    for (const rec of currentRecs) {
      const overrideOpt = overrides[String(rec.questionNumber)];
      if (overrideOpt !== undefined) {
        await db
          .update(recognizedAnswers)
          .set({
            manualOverrideOption: String(overrideOpt).trim().toUpperCase(),
            isOverridden: true,
          })
          .where(eq(recognizedAnswers.id, rec.id));
      }
    }

    const updatedRecs = await db
      .select()
      .from(recognizedAnswers)
      .where(eq(recognizedAnswers.submissionId, submissionId));

    const keyRows = await db.select().from(answerKeys).where(eq(answerKeys.examinationId, exam.id));
    const keyMap: Record<number, string> = {};
    for (const k of keyRows) {
      keyMap[k.questionNumber] = k.correctOption;
    }

    const summary = evaluateAnswers(
      updatedRecs.map((r) => ({ ...r, classification: r.classification as BubbleClassification })),
      keyMap,
      {
        totalQuestions: exam.totalQuestions,
        marksPerCorrect: exam.marksPerCorrect,
        negativeMarksPerWrong: exam.negativeMarksPerWrong,
        unansweredMarks: exam.unansweredMarks,
        multipleMarkPolicy: exam.multipleMarkPolicy as 'treat_as_wrong' | 'zero_marks' | 'flag_for_review',
        passPercentage: exam.passPercentage,
      }
    );

    if (summary.hasUnresolvedMultipleMarks) {
      res.status(400).json({
        error: 'Multiple-marked responses must be manually resolved before finalizing under this exam policy.',
      });
      return;
    }

    await db
      .update(omrSubmissions)
      .set({
        studentId: student.id,
        scannedRollNumber: student.rollNumber,
        scannedRegNumber: student.registrationNumber,
        scannedStudentName: student.fullName,
        status: 'evaluated',
      })
      .where(eq(omrSubmissions.id, submissionId));

    const [evalRow] = await db
      .insert(evaluationResults)
      .values({
        submissionId,
        examinationId: exam.id,
        studentId: student.id,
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
        finalizedBy: req.dbUser!.id,
      })
      .onConflictDoUpdate({
        target: [evaluationResults.examinationId, evaluationResults.studentId],
        set: {
          submissionId,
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
          finalizedBy: req.dbUser!.id,
          finalizedAt: new Date(),
        },
      })
      .returning();

    const marksheetNumber = `MS-${exam.examCode}-${student.rollNumber}-V1`;
    await db
      .insert(generatedMarksheets)
      .values({
        evaluationId: evalRow.id,
        marksheetNumber,
        version: 1,
        generatedBy: req.dbUser!.id,
      })
      .onConflictDoNothing();

    await db.insert(auditLogs).values({
      actorUserId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      action: 'SUBMISSION_EVALUATED',
      entityType: 'evaluation_result',
      entityId: `${exam.examCode}-${student.rollNumber}`,
      previousValue: null,
      newValue: {
        finalMarks: summary.finalMarks,
        percentage: summary.percentage,
        overridesApplied: Object.keys(overrides).length,
      },
      reason: String(req.body?.reason || 'Verified and finalized OMR evaluation'),
    });

    res.json({ evaluation: evalRow, summary });
  } catch (error) {
    console.error('Submission evaluation failed:', error);
    res.status(500).json({ error: 'Failed to finalize OMR evaluation.' });
  }
});

app.get('/api/results/:id/pdf', requireAuth, async (req: AuthRequest, res) => {
  try {
    const evalId = Number(req.params.id);
    if (!Number.isInteger(evalId)) {
      res.status(400).json({ error: 'Invalid evaluation ID.' });
      return;
    }

    const payload = await loadBootstrapPayload(req.dbUser!);
    const target = payload.results.find((r) => r.id === evalId);
    if (!target) {
      res.status(404).json({ error: 'Marksheet not found or access denied.' });
      return;
    }

    const sealBytes = loadSealBytes();
    const pdfBytes = await generateMarksheetPdf(target, sealBytes);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${target.examCode}_${target.rollNumber}_Marksheet.pdf"`
    );
    res.send(Buffer.from(pdfBytes));
  } catch (error) {
    console.error('PDF generation failed:', error);
    res.status(500).json({ error: 'Failed to generate PDF marksheet.' });
  }
});

app.post('/api/results/bulk-zip', requireAuth, requireRoles('super_admin', 'exam_admin', 'examiner'), async (req: AuthRequest, res) => {
  try {
    const ids = Array.isArray(req.body?.evaluationIds) ? req.body.evaluationIds.map(Number) : [];
    const payload = await loadBootstrapPayload(req.dbUser!);
    const selected = ids.length > 0 ? payload.results.filter((r) => ids.includes(r.id)) : payload.results;

    if (selected.length === 0) {
      res.status(400).json({ error: 'No evaluated results selected for ZIP export.' });
      return;
    }

    const sealBytes = loadSealBytes();
    const zipBytes = await generateMarksheetsZip(selected, sealBytes);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="RJU_Marksheets_Batch.zip"');
    res.send(Buffer.from(zipBytes));
  } catch (error) {
    console.error('Bulk ZIP export failed:', error);
    res.status(500).json({ error: 'Failed to generate marksheet ZIP archive.' });
  }
});

app.post('/api/results/:id/regenerate-marksheet', requireAuth, requireRoles('super_admin', 'exam_admin'), async (req: AuthRequest, res) => {
  try {
    const evalId = Number(req.params.id);
    if (!Number.isInteger(evalId)) {
      res.status(400).json({ error: 'Invalid evaluation ID.' });
      return;
    }

    const existing = await db
      .select()
      .from(generatedMarksheets)
      .where(eq(generatedMarksheets.evaluationId, evalId))
      .orderBy(desc(generatedMarksheets.version))
      .limit(1);

    const nextVer = existing.length > 0 ? existing[0].version + 1 : 1;
    const baseNo = existing.length > 0 ? existing[0].marksheetNumber.replace(/-V\d+$/, '') : `RJU-MS-${evalId}`;
    const nextNumber = `${baseNo}-V${nextVer}`;

    const [created] = await db
      .insert(generatedMarksheets)
      .values({
        evaluationId: evalId,
        marksheetNumber: nextNumber,
        version: nextVer,
        generatedBy: req.dbUser!.id,
      })
      .returning();

    await db.insert(auditLogs).values({
      actorUserId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      action: 'MARKSHEET_REGENERATED',
      entityType: 'generated_marksheet',
      entityId: nextNumber,
      previousValue: existing[0] ? { version: existing[0].version } : null,
      newValue: { version: nextVer },
      reason: String(req.body?.reason || 'Authorized marksheet regeneration'),
    });

    res.json(created);
  } catch (error) {
    console.error('Regenerate marksheet failed:', error);
    res.status(500).json({ error: 'Failed to regenerate marksheet.' });
  }
});

app.post('/api/students', requireAuth, requireRoles('super_admin', 'exam_admin'), async (req: AuthRequest, res) => {
  try {
    const body = req.body;
    if (!body?.rollNumber || !body?.registrationNumber || !body?.fullName || !body?.facultyId || !body?.programId) {
      res.status(400).json({ error: 'Missing required student fields.' });
      return;
    }

    const normalizedRoll = String(body.rollNumber).trim();
    const normalizedReg = String(body.registrationNumber).trim();
    const existingStudent = await db
      .select({ id: students.id, rollNumber: students.rollNumber, registrationNumber: students.registrationNumber })
      .from(students)
      .where(or(eq(students.rollNumber, normalizedRoll), eq(students.registrationNumber, normalizedReg)))
      .limit(1);

    if (existingStudent.length > 0) {
      const conflictField =
        existingStudent[0].rollNumber === normalizedRoll ? `Roll number "${normalizedRoll}"` : `Registration number "${normalizedReg}"`;
      res.status(409).json({ error: `${conflictField} is already registered.` });
      return;
    }

    const [created] = await db
      .insert(students)
      .values({
        rollNumber: normalizedRoll,
        registrationNumber: normalizedReg,
        fullName: String(body.fullName).trim(),
        email: body.email ? String(body.email).trim().toLowerCase() : null,
        facultyId: Number(body.facultyId),
        programId: Number(body.programId),
        semester: Number(body.semester || 1),
      })
      .returning();

    res.status(201).json(created);
  } catch (error) {
    if (isUniqueViolation(error)) {
      res.status(409).json({ error: 'Roll number or registration number already exists.' });
      return;
    }
    console.error('Create student failed:', error);
    res.status(500).json({ error: 'Failed to register student.' });
  }
});

app.put('/api/users/:id/role', requireAuth, requireRoles('super_admin'), async (req: AuthRequest, res) => {
  try {
    const targetId = Number(req.params.id);
    const nextRole = String(req.body?.role) as UserRole;
    const allowed: UserRole[] = ['super_admin', 'exam_admin', 'examiner', 'student'];
    if (!Number.isInteger(targetId) || !allowed.includes(nextRole)) {
      res.status(400).json({ error: 'Invalid user ID or role.' });
      return;
    }

    const [existing] = await db.select().from(users).where(eq(users.id, targetId)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const [updated] = await db
      .update(users)
      .set({
        role: nextRole,
        isActive: req.body?.isActive !== undefined ? Boolean(req.body.isActive) : existing.isActive,
        studentId: req.body?.studentId !== undefined ? (req.body.studentId ? Number(req.body.studentId) : null) : existing.studentId,
      })
      .where(eq(users.id, targetId))
      .returning();

    await db.insert(auditLogs).values({
      actorUserId: req.dbUser!.id,
      actorEmail: req.dbUser!.email,
      action: 'USER_ROLE_UPDATED',
      entityType: 'user',
      entityId: existing.email,
      previousValue: { role: existing.role, isActive: existing.isActive },
      newValue: { role: updated.role, isActive: updated.isActive },
      reason: 'Role updated by Super Administrator',
    });

    res.json(updated);
  } catch (error) {
    console.error('Update user role failed:', error);
    res.status(500).json({ error: 'Failed to update user permissions.' });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RJU Smart OMR Evaluation Server listening on port ${PORT}`);
  });
}

startServer();
