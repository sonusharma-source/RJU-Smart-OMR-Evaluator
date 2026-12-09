import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { createSandboxDataset } from '../data/demoSeed';
import { evaluateAnswers } from '../engine/evaluator';
import { DEFAULT_TEMPLATE_LAYOUT, processOmrPixels } from '../engine/omrVision';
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
  UserRole,
} from '../types/omr';

export type WorkspaceMode = 'unauthenticated' | 'sandbox' | 'cloudsql';

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface WorkspaceContextValue {
  mode: WorkspaceMode;
  loading: boolean;
  firebaseUser: User | null;
  currentUser: UserDto | null;
  faculties: FacultyDto[];
  programs: ProgramDto[];
  templates: OmrTemplateDto[];
  students: StudentDto[];
  examinations: ExaminationDto[];
  answerKeys: Record<number, Record<number, string>>;
  submissions: OmrSubmissionDto[];
  results: EvaluationResultDto[];
  users: UserDto[];
  auditLogs: AuditLogDto[];
  darkMode: boolean;
  toasts: ToastMessage[];
  toggleDarkMode: () => void;
  notify: (type: ToastMessage['type'], text: string) => void;
  dismissToast: (id: number) => void;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  enterSandbox: (role?: UserRole) => void;
  switchSandboxRole: (role: UserRole) => void;
  createExamination: (input: {
    examCode: string;
    title: string;
    academicYear: string;
    facultyId: number;
    programId: number;
    semester: number;
    examDate: string;
    templateId: number;
    totalQuestions: number;
    optionsCount: number;
    marksPerCorrect: number;
    negativeMarksPerWrong: number;
    unansweredMarks: number;
    multipleMarkPolicy: 'treat_as_wrong' | 'zero_marks' | 'flag_for_review';
    passPercentage: number;
  }) => Promise<boolean>;
  saveAnswerKey: (examId: number, answers: Record<number, string>) => Promise<boolean>;
  scanOmrSheet: (input: {
    examinationId: number;
    filename: string;
    imageDataUrl: string;
    rgbaPixels: Uint8ClampedArray;
    width: number;
    height: number;
    rollOverride?: string;
  }) => Promise<OmrSubmissionDto | null>;
  verifyAndEvaluateSubmission: (input: {
    submissionId: number;
    studentId: number;
    overrides: Record<number, string>;
    reason?: string;
  }) => Promise<EvaluationResultDto | null>;
  registerStudent: (input: {
    rollNumber: string;
    registrationNumber: string;
    fullName: string;
    email?: string;
    facultyId: number;
    programId: number;
    semester: number;
  }) => Promise<boolean>;
  regenerateMarksheet: (evaluationId: number, reason?: string) => Promise<boolean>;
  updateUserRole: (userId: number, role: UserRole, isActive?: boolean, studentId?: number | null) => Promise<boolean>;
  getAuthToken: () => Promise<string | null>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mode, setMode] = useState<WorkspaceMode>('unauthenticated');
  const [loading, setLoading] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [currentUser, setCurrentUser] = useState<UserDto | null>(null);

  const [faculties, setFaculties] = useState<FacultyDto[]>([]);
  const [programs, setPrograms] = useState<ProgramDto[]>([]);
  const [templates, setTemplates] = useState<OmrTemplateDto[]>([]);
  const [students, setStudents] = useState<StudentDto[]>([]);
  const [examinations, setExaminations] = useState<ExaminationDto[]>([]);
  const [answerKeys, setAnswerKeys] = useState<Record<number, Record<number, string>>>({});
  const [submissions, setSubmissions] = useState<OmrSubmissionDto[]>([]);
  const [results, setResults] = useState<EvaluationResultDto[]>([]);
  const [users, setUsers] = useState<UserDto[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogDto[]>([]);

  const [darkMode, setDarkMode] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const idTokenRef = useRef<string | null>(null);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => !prev);
  }, []);

  const getAuthToken = useCallback(async (): Promise<string | null> => {
    if (!firebaseUser) return null;
    const token = await firebaseUser.getIdToken();
    idTokenRef.current = token;
    return token;
  }, [firebaseUser]);

  const loadCloudBootstrap = useCallback(async (user: User) => {
    setLoading(true);
    try {
      const token = await user.getIdToken();
      idTokenRef.current = token;
      const res = await fetch('/api/bootstrap', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to load university data');
      }
      const data = await res.json();
      setCurrentUser(data.currentUser);
      setFaculties(data.faculties || []);
      setPrograms(data.programs || []);
      setTemplates(data.templates || []);
      setStudents(data.students || []);
      setExaminations(data.examinations || []);
      setAnswerKeys(data.answerKeys || {});
      setSubmissions(data.submissions || []);
      setResults(data.results || []);
      setUsers(data.users || []);
      setAuditLogs(data.auditLogs || []);
      setMode('cloudsql');
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Unable to connect to Cloud SQL backend.';
      notify('error', msg);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  const enterSandbox = useCallback((role: UserRole = 'super_admin') => {
    const seed = createSandboxDataset();
    setFaculties(seed.faculties);
    setPrograms(seed.programs);
    setTemplates(seed.templates);
    setStudents(seed.students);
    setExaminations(seed.examinations);
    setAnswerKeys(seed.answerKeys);
    setSubmissions(seed.submissions);
    setResults(seed.results);
    setUsers(seed.users);
    setAuditLogs(seed.auditLogs);
    const matchingUser = seed.users.find((u) => u.role === role) ?? seed.users[0];
    setCurrentUser(matchingUser);
    setMode('sandbox');
  }, []);

  const switchSandboxRole = useCallback(
    (role: UserRole) => {
      if (mode !== 'sandbox') return;
      const matchingUser = users.find((u) => u.role === role) ?? {
        id: 99,
        uid: `sandbox-${role}`,
        email: `${role}@rju.edu`,
        fullName: role.replace('_', ' ').toUpperCase(),
        role,
        studentId: role === 'student' ? students[0]?.id ?? 1 : null,
        isActive: true,
        createdAt: new Date().toISOString(),
      };
      setCurrentUser(matchingUser);
      notify('info', `Switched preview role to ${matchingUser.fullName}`);
    },
    [mode, notify, students, users]
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      enterSandbox('super_admin');
    }
  }, [enterSandbox]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await loadCloudBootstrap(user);
      } else {
        idTokenRef.current = null;
      }
    });
    return () => unsub();
  }, [loadCloudBootstrap]);

  const signInWithGoogle = useCallback(async () => {
    try {
      setLoading(true);
      await signInWithPopup(auth, googleAuthProvider);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Google Sign-In failed.';
      notify('error', msg);
      setLoading(false);
    }
  }, [notify]);

  const logout = useCallback(async () => {
    if (firebaseUser) {
      await signOut(auth);
    }
    idTokenRef.current = null;
    setCurrentUser(null);
    setMode('unauthenticated');
  }, [firebaseUser]);

  const createExamination: WorkspaceContextValue['createExamination'] = useCallback(
    async (input) => {
      if (mode === 'cloudsql' && firebaseUser) {
        try {
          const token = await firebaseUser.getIdToken();
          const res = await fetch('/api/examinations', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(input),
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Failed to create examination');
          }
          await loadCloudBootstrap(firebaseUser);
          notify('success', `Examination ${input.examCode.toUpperCase()} created.`);
          return true;
        } catch (err: unknown) {
          notify('error', err instanceof Error ? err.message : 'Create examination failed.');
          return false;
        }
      }

      // Sandbox mode
      const normalizedCode = input.examCode.trim().toUpperCase();
      if (examinations.some((e) => e.examCode.trim().toUpperCase() === normalizedCode)) {
        notify('error', `Examination code "${normalizedCode}" already exists. Please use a unique exam code.`);
        return false;
      }
      const fac = faculties.find((f) => f.id === input.facultyId);
      const prog = programs.find((p) => p.id === input.programId);
      const nextId = Math.max(0, ...examinations.map((e) => e.id)) + 1;
      const newExam: ExaminationDto = {
        id: nextId,
        examCode: normalizedCode,
        title: input.title.trim(),
        academicYear: input.academicYear,
        facultyId: input.facultyId,
        programId: input.programId,
        facultyName: fac?.name || '',
        programName: prog?.name || '',
        semester: input.semester,
        examDate: input.examDate,
        templateId: input.templateId,
        totalQuestions: input.totalQuestions,
        optionsCount: input.optionsCount,
        marksPerCorrect: input.marksPerCorrect,
        negativeMarksPerWrong: input.negativeMarksPerWrong,
        unansweredMarks: input.unansweredMarks,
        multipleMarkPolicy: input.multipleMarkPolicy,
        passPercentage: input.passPercentage,
        status: 'active',
        answerKeyCount: 0,
      };
      setExaminations((prev) => [newExam, ...prev]);
      setAuditLogs((prev) => [
        {
          id: Date.now(),
          actorEmail: currentUser?.email || 'admin@rju.edu',
          action: 'EXAMINATION_CREATED',
          entityType: 'examination',
          entityId: newExam.examCode,
          previousValue: null,
          newValue: { title: newExam.title, totalQuestions: newExam.totalQuestions },
          reason: 'Created via Examination Manager',
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      notify('success', `Examination ${newExam.examCode} created.`);
      return true;
    },
    [currentUser?.email, examinations, faculties, firebaseUser, loadCloudBootstrap, mode, notify, programs]
  );

  const saveAnswerKey: WorkspaceContextValue['saveAnswerKey'] = useCallback(
    async (examId, answers) => {
      if (mode === 'cloudsql' && firebaseUser) {
        try {
          const token = await firebaseUser.getIdToken();
          const res = await fetch(`/api/examinations/${examId}/answer-key`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ answers }),
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Failed to save answer key');
          }
          await loadCloudBootstrap(firebaseUser);
          notify('success', 'Official answer key saved.');
          return true;
        } catch (err: unknown) {
          notify('error', err instanceof Error ? err.message : 'Answer key save failed.');
          return false;
        }
      }

      setAnswerKeys((prev) => ({ ...prev, [examId]: { ...answers } }));
      setExaminations((prev) =>
        prev.map((e) => (e.id === examId ? { ...e, answerKeyCount: Object.keys(answers).length } : e))
      );
      setAuditLogs((prev) => [
        {
          id: Date.now(),
          actorEmail: currentUser?.email || 'admin@rju.edu',
          action: 'ANSWER_KEY_UPDATED',
          entityType: 'examination',
          entityId: String(examId),
          previousValue: null,
          newValue: { count: Object.keys(answers).length },
          reason: 'Official key updated',
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      notify('success', 'Official answer key saved.');
      return true;
    },
    [currentUser?.email, firebaseUser, loadCloudBootstrap, mode, notify]
  );

  const scanOmrSheet: WorkspaceContextValue['scanOmrSheet'] = useCallback(
    async (input) => {
      if (mode === 'cloudsql' && firebaseUser) {
        try {
          const token = await firebaseUser.getIdToken();
          const res = await fetch('/api/omr/scan', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              examinationId: input.examinationId,
              filename: input.filename,
              imageDataUrl: input.imageDataUrl,
              scannedRollNumber: input.rollOverride,
            }),
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'OMR scan failed');
          }
          const data = await res.json();
          await loadCloudBootstrap(firebaseUser);
          notify('success', `Scanned ${input.filename} (${Math.round(data.submission.overallConfidence * 100)}% confidence).`);
          return data.submission as OmrSubmissionDto;
        } catch (err: unknown) {
          notify('error', err instanceof Error ? err.message : 'OMR scan failed.');
          return null;
        }
      }

      const exam = examinations.find((e) => e.id === input.examinationId);
      if (!exam) return null;
      const tpl = templates.find((t) => t.id === exam.templateId);
      const layout = tpl?.layoutConfig ?? DEFAULT_TEMPLATE_LAYOUT;

      const scan = processOmrPixels(
        input.rgbaPixels,
        input.width,
        input.height,
        exam.totalQuestions,
        layout
      );

      const roll = input.rollOverride?.trim() || scan.scannedRollNumber;
      const matched = students.find((s) => s.rollNumber === roll);

      const newSub: OmrSubmissionDto = {
        id: Math.max(0, ...submissions.map((s) => s.id)) + 1,
        examinationId: exam.id,
        studentId: matched?.id ?? null,
        scannedRollNumber: roll,
        scannedRegNumber: matched?.registrationNumber ?? '',
        scannedStudentName: matched?.fullName ?? '',
        originalFilename: input.filename,
        fileFormat: input.filename.split('.').pop() || 'png',
        imageDataUrl: input.imageDataUrl,
        alignedPreviewUrl: null,
        overallConfidence: scan.overallConfidence,
        status: scan.needsReviewCount > 0 || !matched ? 'needs_review' : 'verified',
        createdAt: new Date().toISOString(),
        recognizedAnswers: scan.recognizedAnswers,
      };

      setSubmissions((prev) => [newSub, ...prev]);
      notify(
        scan.needsReviewCount > 0 ? 'info' : 'success',
        `Scanned ${input.filename} · Roll ${roll} · ${Math.round(scan.overallConfidence * 100)}% confidence`
      );
      return newSub;
    },
    [examinations, firebaseUser, loadCloudBootstrap, mode, notify, students, submissions, templates]
  );

  const verifyAndEvaluateSubmission: WorkspaceContextValue['verifyAndEvaluateSubmission'] = useCallback(
    async (input) => {
      if (mode === 'cloudsql' && firebaseUser) {
        try {
          const token = await firebaseUser.getIdToken();
          const res = await fetch(`/api/omr/submissions/${input.submissionId}/verify`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              studentId: input.studentId,
              overrides: input.overrides,
              reason: input.reason,
            }),
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Evaluation failed');
          }
          await loadCloudBootstrap(firebaseUser);
          notify('success', 'OMR submission verified and evaluated.');
          return null;
        } catch (err: unknown) {
          notify('error', err instanceof Error ? err.message : 'Evaluation failed.');
          return null;
        }
      }

      const sub = submissions.find((s) => s.id === input.submissionId);
      if (!sub) return null;
      const exam = examinations.find((e) => e.id === sub.examinationId);
      const stu = students.find((s) => s.id === input.studentId);
      if (!exam || !stu) {
        notify('error', 'Select a valid student record before finalizing.');
        return null;
      }

      const key = answerKeys[exam.id] || {};
      if (Object.keys(key).length === 0) {
        notify('error', 'No answer key configured for this examination.');
        return null;
      }

      const updatedAnswers = sub.recognizedAnswers.map((r) => {
        const ov = input.overrides[r.questionNumber];
        if (ov !== undefined) {
          return { ...r, manualOverrideOption: ov, isOverridden: true };
        }
        return r;
      });

      const summary = evaluateAnswers(updatedAnswers, key, {
        totalQuestions: exam.totalQuestions,
        marksPerCorrect: exam.marksPerCorrect,
        negativeMarksPerWrong: exam.negativeMarksPerWrong,
        unansweredMarks: exam.unansweredMarks,
        multipleMarkPolicy: exam.multipleMarkPolicy,
        passPercentage: exam.passPercentage,
      });

      if (summary.hasUnresolvedMultipleMarks) {
        notify('error', 'Resolve multiple-marked questions before finalizing under this examination policy.');
        return null;
      }

      setSubmissions((prev) =>
        prev.map((s) =>
          s.id === sub.id
            ? {
                ...s,
                studentId: stu.id,
                scannedRollNumber: stu.rollNumber,
                scannedRegNumber: stu.registrationNumber,
                scannedStudentName: stu.fullName,
                status: 'evaluated',
                recognizedAnswers: updatedAnswers,
              }
            : s
        )
      );

      const existingIdx = results.findIndex(
        (r) => r.examinationId === exam.id && r.studentId === stu.id
      );
      const evalId = existingIdx >= 0 ? results[existingIdx].id : Math.max(0, ...results.map((r) => r.id)) + 1;
      const newResult: EvaluationResultDto = {
        id: evalId,
        submissionId: sub.id,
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
        finalizedAt: new Date().toISOString(),
        marksheetNumber: `MS-${exam.examCode}-${stu.rollNumber}-V1`,
        marksheetVersion: 1,
        questionBreakdown: summary.questionBreakdown,
      };

      setResults((prev) => {
        if (existingIdx >= 0) {
          return prev.map((item, i) => (i === existingIdx ? newResult : item));
        }
        return [newResult, ...prev];
      });

      setAuditLogs((prev) => [
        {
          id: Date.now(),
          actorEmail: currentUser?.email || 'admin@rju.edu',
          action: 'SUBMISSION_EVALUATED',
          entityType: 'evaluation_result',
          entityId: `${exam.examCode}-${stu.rollNumber}`,
          previousValue: null,
          newValue: { finalMarks: newResult.finalMarks, percentage: newResult.percentage },
          reason: input.reason || 'Verified and finalized OMR evaluation',
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);

      notify('success', `Evaluated ${stu.fullName} (${stu.rollNumber}): ${newResult.finalMarks}/${newResult.maxMarks}`);
      return newResult;
    },
    [answerKeys, currentUser?.email, examinations, firebaseUser, loadCloudBootstrap, mode, notify, results, students, submissions]
  );

  const registerStudent: WorkspaceContextValue['registerStudent'] = useCallback(
    async (input) => {
      if (mode === 'cloudsql' && firebaseUser) {
        try {
          const token = await firebaseUser.getIdToken();
          const res = await fetch('/api/students', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(input),
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Student registration failed');
          }
          await loadCloudBootstrap(firebaseUser);
          notify('success', `Registered ${input.fullName} (${input.rollNumber}).`);
          return true;
        } catch (err: unknown) {
          notify('error', err instanceof Error ? err.message : 'Student registration failed.');
          return false;
        }
      }

      const roll = input.rollNumber.trim();
      const reg = input.registrationNumber.trim();
      if (students.some((s) => s.rollNumber === roll || s.registrationNumber === reg)) {
        notify('error', 'Roll number or registration number is already registered.');
        return false;
      }

      const fac = faculties.find((f) => f.id === input.facultyId);
      const prog = programs.find((p) => p.id === input.programId);
      const newStu: StudentDto = {
        id: Math.max(0, ...students.map((s) => s.id)) + 1,
        rollNumber: roll,
        registrationNumber: reg,
        fullName: input.fullName.trim(),
        email: input.email?.trim() || null,
        facultyId: input.facultyId,
        programId: input.programId,
        semester: input.semester,
        facultyName: fac?.name || '',
        programName: prog?.name || '',
      };
      setStudents((prev) => [...prev, newStu]);
      notify('success', `Registered ${newStu.fullName} (${newStu.rollNumber}).`);
      return true;
    },
    [faculties, firebaseUser, loadCloudBootstrap, mode, notify, programs, students]
  );

  const regenerateMarksheet: WorkspaceContextValue['regenerateMarksheet'] = useCallback(
    async (evaluationId, reason) => {
      if (mode === 'cloudsql' && firebaseUser) {
        try {
          const token = await firebaseUser.getIdToken();
          const res = await fetch(`/api/results/${evaluationId}/regenerate-marksheet`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ reason }),
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Failed to regenerate marksheet');
          }
          await loadCloudBootstrap(firebaseUser);
          notify('success', 'Marksheet version regenerated.');
          return true;
        } catch (err: unknown) {
          notify('error', err instanceof Error ? err.message : 'Regeneration failed.');
          return false;
        }
      }

      setResults((prev) =>
        prev.map((r) => {
          if (r.id !== evaluationId) return r;
          const nextVer = (r.marksheetVersion ?? 1) + 1;
          const base = (r.marksheetNumber || `RJU-${r.examCode}-${r.rollNumber}`).replace(/-V\d+$/, '');
          return {
            ...r,
            marksheetVersion: nextVer,
            marksheetNumber: `${base}-V${nextVer}`,
          };
        })
      );
      notify('success', 'Official marksheet version regenerated.');
      return true;
    },
    [firebaseUser, loadCloudBootstrap, mode, notify]
  );

  const updateUserRole: WorkspaceContextValue['updateUserRole'] = useCallback(
    async (userId, role, isActive, studentId) => {
      if (mode === 'cloudsql' && firebaseUser) {
        try {
          const token = await firebaseUser.getIdToken();
          const res = await fetch(`/api/users/${userId}/role`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ role, isActive, studentId }),
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Failed to update role');
          }
          await loadCloudBootstrap(firebaseUser);
          notify('success', 'User access permissions updated.');
          return true;
        } catch (err: unknown) {
          notify('error', err instanceof Error ? err.message : 'Role update failed.');
          return false;
        }
      }

      setUsers((prev) =>
        prev.map((u) =>
          u.id === userId
            ? {
                ...u,
                role,
                isActive: isActive !== undefined ? isActive : u.isActive,
                studentId: studentId !== undefined ? studentId : u.studentId,
              }
            : u
        )
      );
      notify('success', 'User permissions updated.');
      return true;
    },
    [firebaseUser, loadCloudBootstrap, mode, notify]
  );

  return (
    <WorkspaceContext.Provider
      value={{
        mode,
        loading,
        firebaseUser,
        currentUser,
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
        darkMode,
        toasts,
        toggleDarkMode,
        notify,
        dismissToast,
        signInWithGoogle,
        logout,
        enterSandbox,
        switchSandboxRole,
        createExamination,
        saveAnswerKey,
        scanOmrSheet,
        verifyAndEvaluateSubmission,
        registerStudent,
        regenerateMarksheet,
        updateUserRole,
        getAuthToken,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
};

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
