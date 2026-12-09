import React from 'react';
import { ArrowRight, ShieldCheck, ScanLine, FileSpreadsheet, FileCheck2 } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import type { UserRole } from '../types/omr';

const ROLE_CARDS: Array<{ role: UserRole; label: string; summary: string }> = [
  {
    role: 'super_admin',
    label: 'Super Administrator',
    summary: 'Full governance, exam creation, answer keys, OMR scanning, user RBAC, and audit logs.',
  },
  {
    role: 'exam_admin',
    label: 'Examination Administrator',
    summary: 'Create exams, configure marking schemes, batch scan OMR sheets, and issue marksheets.',
  },
  {
    role: 'examiner',
    label: 'Teacher / Examiner',
    summary: 'Review flagged OMR recognitions, verify student answers, and inspect class results.',
  },
  {
    role: 'student',
    label: 'Student Portal',
    summary: 'View personal examination performance, question breakdown, and download official PDF marksheet.',
  },
];

export const AuthPortal: React.FC = () => {
  const { signInWithGoogle, enterSandbox, loading, darkMode, toggleDarkMode } = useWorkspace();

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="w-full border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
            <img
              src="/src/assets/images/rju_university_seal_1796480797446.jpg"
              alt="RJU University Official Crest"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-md object-contain bg-white border border-slate-200 dark:border-slate-700"
            />
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
              RJU Smart OMR
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#capabilities" className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#roles" className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0">
              Role Access
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={toggleDarkMode}
              className="px-3 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              {darkMode ? 'Light Mode' : 'Dark Mode'}
            </button>
            <button
              type="button"
              onClick={signInWithGoogle}
              disabled={loading}
              className="px-4 py-2 text-xs font-semibold rounded-md bg-[#0F274A] dark:bg-blue-600 text-white hover:bg-[#163769] dark:hover:bg-blue-500 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              Sign in with Google
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-10 space-y-12">
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p className="text-xs font-semibold tracking-wider text-blue-700 dark:text-blue-400">
              RJU UNIVERSITY · OFFICE OF THE CONTROLLER OF EXAMINATIONS
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
              Automated OMR Scanning and University Evaluation
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              Scan answer sheets via file batch upload or camera, correct perspective skew automatically, apply configurable negative marking schemes, verify uncertain bubbles side-by-side, and issue official PDF marksheets.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={signInWithGoogle}
                disabled={loading}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold rounded-md bg-[#0F274A] dark:bg-blue-600 text-white hover:bg-[#163769] dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Sign in with University Google Account</span>
              </button>
              <button
                type="button"
                onClick={() => enterSandbox('super_admin')}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Open Interactive Workspace</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="pt-2 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="whitespace-nowrap">Cloud SQL PostgreSQL</span>
              <span aria-hidden="true">·</span>
              <span className="whitespace-nowrap">Perspective-Corrected Bubble CV</span>
              <span aria-hidden="true">·</span>
              <span className="whitespace-nowrap">Official A4 PDF &amp; ZIP Marksheets</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[300px] rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-800">
              <img
                src="/src/assets/images/rju_campus_hall_1796480798302.jpg"
                alt="RJU University Examination and Administrative Hall"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </section>

        <section id="capabilities" className="grid grid-cols-1 md:grid-cols-3 gap-6 border-t border-slate-200 dark:border-slate-800 pt-10">
          <div className="p-6 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
            <ScanLine className="w-5 h-5 text-blue-700 dark:text-blue-400" />
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Intelligent Sheet Alignment
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Detects corner fiducial markers, applies 2D perspective homography, extracts 6-digit roll bubbles, and flags blank or multi-marked questions with confidence scores.
            </p>
          </div>
          <div className="p-6 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
            <FileSpreadsheet className="w-5 h-5 text-blue-700 dark:text-blue-400" />
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Configurable Evaluation Rules
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Define per-exam positive marks, decimal negative marking, unanswered rules, and multiple-mark policies with duplicate evaluation prevention and full audit logs.
            </p>
          </div>
          <div className="p-6 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
            <FileCheck2 className="w-5 h-5 text-blue-700 dark:text-blue-400" />
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Official PDF Marksheets
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Generates printable RJU University A4 marksheets with question-by-question grids, Excel/CSV result tables, and one-click batch ZIP archives.
            </p>
          </div>
        </section>

        <section id="roles" className="border-t border-slate-200 dark:border-slate-800 pt-10 space-y-5">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Preview Role-Based Workspaces
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
              Sign in with Google above for Cloud SQL persistence, or launch a role workspace immediately to evaluate scanning, grading, and marksheet generation.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {ROLE_CARDS.map((card) => (
              <button
                key={card.role}
                type="button"
                onClick={() => enterSandbox(card.role)}
                className="text-left p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-600 dark:hover:border-blue-500 transition-colors flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    {card.label}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {card.summary}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-400">
                  Launch View <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
};
