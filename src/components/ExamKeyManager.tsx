import React, { useEffect, useState } from 'react';
import { Plus, Save, UserPlus, CheckCircle2, Printer } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { renderOmrSheetToCanvas } from '../engine/omrSheetCanvas';
import type { MultipleMarkPolicy } from '../types/omr';

export const ExamKeyManager: React.FC = () => {
  const {
    examinations,
    faculties,
    programs,
    templates,
    students,
    answerKeys,
    currentUser,
    createExamination,
    saveAnswerKey,
    registerStudent,
    notify,
  } = useWorkspace();

  const canManage = currentUser?.role === 'super_admin' || currentUser?.role === 'exam_admin';

  const [selectedExamId, setSelectedExamId] = useState<number>(examinations[0]?.id ?? 0);
  const [draftKey, setDraftKey] = useState<Record<number, string>>({});
  const [bulkString, setBulkString] = useState('');
  const [showCreateExam, setShowCreateExam] = useState(false);
  const [showStudentModal, setShowStudentModal] = useState(false);

  // Create Exam form state
  const [examCode, setExamCode] = useState('');
  const [title, setTitle] = useState('');
  const [academicYear, setAcademicYear] = useState('2026-2027');
  const [facultyId, setFacultyId] = useState<number>(faculties[0]?.id ?? 1);
  const [programId, setProgramId] = useState<number>(programs[0]?.id ?? 1);
  const [semester, setSemester] = useState(4);
  const [examDate, setExamDate] = useState('2026-12-10');
  const [templateId, setTemplateId] = useState<number>(templates[0]?.id ?? 1);
  const [totalQuestions, setTotalQuestions] = useState(20);
  const [optionsCount, setOptionsCount] = useState(4);
  const [marksPerCorrect, setMarksPerCorrect] = useState(1);
  const [negativeMarksPerWrong, setNegativeMarksPerWrong] = useState(0.25);
  const [unansweredMarks, setUnansweredMarks] = useState(0);
  const [multipleMarkPolicy, setMultipleMarkPolicy] = useState<MultipleMarkPolicy>('treat_as_wrong');
  const [passPercentage, setPassPercentage] = useState(40);

  // Student registration state
  const [stuRoll, setStuRoll] = useState('');
  const [stuReg, setStuReg] = useState('');
  const [stuName, setStuName] = useState('');
  const [stuEmail, setStuEmail] = useState('');
  const [stuFaculty, setStuFaculty] = useState<number>(faculties[0]?.id ?? 1);
  const [stuProgram, setStuProgram] = useState<number>(programs[0]?.id ?? 1);
  const [stuSem, setStuSem] = useState(4);
  const [creatingExam, setCreatingExam] = useState(false);
  const [registeringStudent, setRegisteringStudent] = useState(false);
  const [examFormError, setExamFormError] = useState<string | null>(null);
  const [studentFormError, setStudentFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedExamId && examinations.length > 0) {
      setSelectedExamId(examinations[0].id);
    }
  }, [examinations, selectedExamId]);

  const activeExam = examinations.find((e) => e.id === selectedExamId) ?? examinations[0];

  useEffect(() => {
    if (activeExam) {
      setDraftKey(answerKeys[activeExam.id] ? { ...answerKeys[activeExam.id] } : {});
    }
  }, [activeExam, answerKeys]);

  const optionLetters = activeExam
    ? ['A', 'B', 'C', 'D', 'E'].slice(0, activeExam.optionsCount)
    : ['A', 'B', 'C', 'D'];

  const handleApplyBulk = () => {
    if (!activeExam) return;
    const cleaned = bulkString.toUpperCase().replace(/[^A-E]/g, '');
    if (!cleaned) {
      notify('error', 'Enter option letters like ABCDABCD...');
      return;
    }
    const next: Record<number, string> = { ...draftKey };
    for (let i = 0; i < Math.min(cleaned.length, activeExam.totalQuestions); i++) {
      const ch = cleaned[i];
      if (optionLetters.includes(ch)) {
        next[i + 1] = ch;
      }
    }
    setDraftKey(next);
    notify('info', `Applied ${Math.min(cleaned.length, activeExam.totalQuestions)} answers to draft key.`);
  };

  const handleSaveKey = async () => {
    if (!activeExam) return;
    await saveAnswerKey(activeExam.id, draftKey);
  };

  const examFacultyPrograms = programs.filter((p) => p.facultyId === facultyId);
  const visibleExamPrograms = examFacultyPrograms.length > 0 ? examFacultyPrograms : programs;
  const studentFacultyPrograms = programs.filter((p) => p.facultyId === stuFaculty);
  const visibleStudentPrograms = studentFacultyPrograms.length > 0 ? studentFacultyPrograms : programs;

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingExam) return;
    setExamFormError(null);

    const normalizedCode = examCode.trim().toUpperCase();
    if (!normalizedCode || !title.trim()) {
      const msg = 'Examination code and title are required.';
      setExamFormError(msg);
      notify('error', msg);
      return;
    }

    if (examinations.some((ex) => ex.examCode.trim().toUpperCase() === normalizedCode)) {
      const msg = `Examination code "${normalizedCode}" already exists. Please enter a unique exam code.`;
      setExamFormError(msg);
      notify('error', msg);
      return;
    }

    setCreatingExam(true);
    try {
      const ok = await createExamination({
        examCode: normalizedCode,
        title,
        academicYear,
        facultyId,
        programId,
        semester,
        examDate,
        templateId,
        totalQuestions,
        optionsCount,
        marksPerCorrect,
        negativeMarksPerWrong,
        unansweredMarks,
        multipleMarkPolicy,
        passPercentage,
      });
      if (ok) {
        setShowCreateExam(false);
        setExamCode('');
        setTitle('');
        setExamFormError(null);
      }
    } finally {
      setCreatingExam(false);
    }
  };

  const handleRegisterStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (registeringStudent) return;
    setStudentFormError(null);

    const roll = stuRoll.trim();
    const reg = stuReg.trim();
    if (!roll || !reg || !stuName.trim()) {
      const msg = 'Roll number, registration number, and student name are required.';
      setStudentFormError(msg);
      notify('error', msg);
      return;
    }

    if (students.some((s) => s.rollNumber === roll || s.registrationNumber === reg)) {
      const msg = 'Roll number or registration number is already registered.';
      setStudentFormError(msg);
      notify('error', msg);
      return;
    }

    setRegisteringStudent(true);
    try {
      const ok = await registerStudent({
        rollNumber: roll,
        registrationNumber: reg,
        fullName: stuName,
        email: stuEmail,
        facultyId: stuFaculty,
        programId: stuProgram,
        semester: stuSem,
      });
      if (ok) {
        setShowStudentModal(false);
        setStuRoll('');
        setStuReg('');
        setStuName('');
        setStuEmail('');
        setStudentFormError(null);
      }
    } finally {
      setRegisteringStudent(false);
    }
  };

  const handleDownloadBlankOmr = () => {
    if (!activeExam) return;
    const tpl = templates.find((t) => t.id === activeExam.templateId);
    const canvas = renderOmrSheetToCanvas({
      examTitle: activeExam.title,
      examCode: activeExam.examCode,
      totalQuestions: activeExam.totalQuestions,
      layout: tpl?.layoutConfig,
    });
    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = `${activeExam.examCode}_Blank_OMR_Sheet.png`;
    link.click();
    notify('success', `Downloaded blank printable OMR sheet for ${activeExam.examCode}.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Examinations &amp; Answer Key Management
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Configure exam marking rules, negative marking formulas, official answer keys, and student records.
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setStudentFormError(null);
                setShowStudentModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Register Student</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setExamFormError(null);
                setShowCreateExam(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#0F274A] dark:bg-blue-600 text-white hover:bg-[#163769] dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Examination</span>
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Examination List */}
        <div className="lg:col-span-4 space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Configured Examinations ({examinations.length})
          </h2>
          <div className="space-y-2.5">
            {examinations.map((exam) => {
              const isSelected = activeExam?.id === exam.id;
              return (
                <button
                  key={exam.id}
                  type="button"
                  onClick={() => setSelectedExamId(exam.id)}
                  className={`w-full text-left p-4 rounded-lg border transition-colors ${
                    isSelected
                      ? 'border-blue-600 dark:border-blue-500 bg-blue-50/60 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-blue-700 dark:text-blue-400">
                      {exam.examCode}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      Sem {exam.semester} · {exam.totalQuestions} Qs
                    </span>
                  </div>
                  <div className="mt-1 font-medium text-sm text-slate-900 dark:text-white">
                    {exam.title}
                  </div>
                  <div className="mt-2 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                    <span>+{exam.marksPerCorrect} / -{exam.negativeMarksPerWrong}</span>
                    <span aria-hidden="true">·</span>
                    <span>Key: {Object.keys(answerKeys[exam.id] || {}).length}/{exam.totalQuestions}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Answer Key Editor */}
        <div className="lg:col-span-8">
          {activeExam ? (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <div className="text-xs font-mono font-semibold text-blue-700 dark:text-blue-400">
                    {activeExam.examCode} · {activeExam.academicYear}
                  </div>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                    {activeExam.title}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {activeExam.facultyName} · {activeExam.programName} · Marking: +{activeExam.marksPerCorrect} correct, −{activeExam.negativeMarksPerWrong} wrong, Pass {activeExam.passPercentage}%
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleDownloadBlankOmr}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Printable OMR Sheet</span>
                  </button>
                  {canManage && (
                    <button
                      type="button"
                      onClick={handleSaveKey}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#0F274A] dark:bg-blue-600 text-white hover:bg-[#163769] dark:hover:bg-blue-500 whitespace-nowrap shrink-0"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Save Answer Key</span>
                    </button>
                  )}
                </div>
              </div>

              {canManage && (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <label htmlFor="bulk-key-input" className="sr-only">
                    Quick Fill Answer Key Sequence
                  </label>
                  <input
                    id="bulk-key-input"
                    type="text"
                    value={bulkString}
                    onChange={(e) => setBulkString(e.target.value)}
                    placeholder="Quick fill sequence (e.g., ABCDABCD...)"
                    className="flex-1 px-3 py-2 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <button
                    type="button"
                    onClick={handleApplyBulk}
                    className="px-3.5 py-2 text-xs font-semibold rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
                  >
                    Apply Sequence
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 max-h-[460px] overflow-y-auto pr-1">
                {Array.from({ length: activeExam.totalQuestions }, (_, i) => i + 1).map((qNum) => {
                  const currentOpt = draftKey[qNum] || '';
                  return (
                    <div
                      key={qNum}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
                    >
                      <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300 w-7">
                        Q{String(qNum).padStart(2, '0')}
                      </span>
                      <div className="flex items-center gap-1">
                        {optionLetters.map((opt) => {
                          const selected = currentOpt === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              disabled={!canManage}
                              aria-label={`Question ${qNum} option ${opt}`}
                              onClick={() => setDraftKey((prev) => ({ ...prev, [qNum]: opt }))}
                              className={`w-7 h-7 rounded text-xs font-semibold transition-colors ${
                                selected
                                  ? 'bg-[#0F274A] dark:bg-blue-600 text-white'
                                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-blue-500'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-800">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>
                    {Object.keys(draftKey).length} of {activeExam.totalQuestions} questions keyed
                  </span>
                </span>
                <span>Registered Students: {students.length}</span>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Create Examination Modal */}
      {showCreateExam && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Create New Examination &amp; Marking Scheme
            </h3>
            {examFormError && (
              <div
                role="alert"
                className="p-3 rounded-md border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300"
              >
                {examFormError}
              </div>
            )}
            <form onSubmit={handleCreateExam} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="exam-code" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Exam Code
                </label>
                <input
                  id="exam-code"
                  type="text"
                  required
                  value={examCode}
                  onChange={(e) => {
                    setExamCode(e.target.value);
                    if (examFormError) setExamFormError(null);
                  }}
                  placeholder="RJU-CS502"
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="exam-title" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Examination Title
                </label>
                <input
                  id="exam-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Database Management Systems"
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="exam-faculty" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Faculty
                </label>
                <select
                  id="exam-faculty"
                  value={facultyId}
                  onChange={(e) => {
                    const nextFacId = Number(e.target.value);
                    setFacultyId(nextFacId);
                    const matchingProg = programs.find((p) => p.facultyId === nextFacId);
                    if (matchingProg) setProgramId(matchingProg.id);
                  }}
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {faculties.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="exam-program" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Program
                </label>
                <select
                  id="exam-program"
                  value={programId}
                  onChange={(e) => setProgramId(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {visibleExamPrograms.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="exam-template" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  OMR Sheet Template
                </label>
                <select
                  id="exam-template"
                  value={templateId}
                  onChange={(e) => {
                    const id = Number(e.target.value);
                    setTemplateId(id);
                    const t = templates.find((item) => item.id === id);
                    if (t) setTotalQuestions(t.totalQuestions);
                  }}
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="exam-total-q" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Total Questions
                </label>
                <input
                  id="exam-total-q"
                  type="number"
                  min={1}
                  max={200}
                  value={totalQuestions}
                  onChange={(e) => setTotalQuestions(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="exam-pos-marks" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Marks Per Correct Answer
                </label>
                <input
                  id="exam-pos-marks"
                  type="number"
                  step="0.25"
                  min="0.25"
                  value={marksPerCorrect}
                  onChange={(e) => setMarksPerCorrect(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="exam-neg-marks" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Negative Marks Per Wrong Answer
                </label>
                <input
                  id="exam-neg-marks"
                  type="number"
                  step="0.05"
                  min="0"
                  value={negativeMarksPerWrong}
                  onChange={(e) => setNegativeMarksPerWrong(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="exam-multi-policy" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Multiple-Marked Policy
                </label>
                <select
                  id="exam-multi-policy"
                  value={multipleMarkPolicy}
                  onChange={(e) => setMultipleMarkPolicy(e.target.value as MultipleMarkPolicy)}
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="treat_as_wrong">Treat as Wrong (Apply Negative)</option>
                  <option value="zero_marks">Zero Marks (No Negative)</option>
                  <option value="flag_for_review">Require Manual Resolution</option>
                </select>
              </div>
              <div>
                <label htmlFor="exam-pass-pct" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Passing Percentage (%)
                </label>
                <input
                  id="exam-pass-pct"
                  type="number"
                  min={1}
                  max={100}
                  value={passPercentage}
                  onChange={(e) => setPassPercentage(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="exam-sem" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Semester
                </label>
                <input
                  id="exam-sem"
                  type="number"
                  min={1}
                  max={10}
                  value={semester}
                  onChange={(e) => setSemester(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="exam-date" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Examination Date
                </label>
                <input
                  id="exam-date"
                  type="date"
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div className="sm:col-span-2 flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateExam(false)}
                  className="px-4 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingExam}
                  className="px-4 py-2 text-xs font-semibold rounded-md bg-[#0F274A] dark:bg-blue-600 text-white hover:bg-[#163769] dark:hover:bg-blue-500 disabled:opacity-60"
                >
                  {creatingExam ? 'Creating...' : 'Create Examination'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Register Student Modal */}
      {showStudentModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Register University Student
            </h3>
            {studentFormError && (
              <div
                role="alert"
                className="p-3 rounded-md border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300"
              >
                {studentFormError}
              </div>
            )}
            <form onSubmit={handleRegisterStudent} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="stu-roll" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    6-Digit Roll Number
                  </label>
                  <input
                    id="stu-roll"
                    type="text"
                    required
                    value={stuRoll}
                    onChange={(e) => setStuRoll(e.target.value)}
                    placeholder="240109"
                    className="w-full px-3 py-2 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="stu-reg" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Registration Number
                  </label>
                  <input
                    id="stu-reg"
                    type="text"
                    required
                    value={stuReg}
                    onChange={(e) => setStuReg(e.target.value)}
                    placeholder="RJU-REG-2024-0109"
                    className="w-full px-3 py-2 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="stu-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Full Name
                </label>
                <input
                  id="stu-name"
                  type="text"
                  required
                  value={stuName}
                  onChange={(e) => setStuName(e.target.value)}
                  placeholder="Kabir Malhotra"
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="stu-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  University Email
                </label>
                <input
                  id="stu-email"
                  type="email"
                  value={stuEmail}
                  onChange={(e) => setStuEmail(e.target.value)}
                  placeholder="kabir.malhotra@rju.edu"
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="stu-fac" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Faculty
                  </label>
                  <select
                    id="stu-fac"
                    value={stuFaculty}
                    onChange={(e) => {
                      const nextFacId = Number(e.target.value);
                      setStuFaculty(nextFacId);
                      const matchingProg = programs.find((p) => p.facultyId === nextFacId);
                      if (matchingProg) setStuProgram(matchingProg.id);
                    }}
                    className="w-full px-2 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {faculties.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="stu-prog" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Program
                  </label>
                  <select
                    id="stu-prog"
                    value={stuProgram}
                    onChange={(e) => setStuProgram(Number(e.target.value))}
                    className="w-full px-2 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {visibleStudentPrograms.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="stu-sem" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Semester
                  </label>
                  <input
                    id="stu-sem"
                    type="number"
                    min={1}
                    max={10}
                    value={stuSem}
                    onChange={(e) => setStuSem(Number(e.target.value))}
                    className="w-full px-2 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowStudentModal(false)}
                  className="px-4 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={registeringStudent}
                  className="px-4 py-2 text-xs font-semibold rounded-md bg-[#0F274A] dark:bg-blue-600 text-white disabled:opacity-60"
                >
                  {registeringStudent ? 'Saving...' : 'Save Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
