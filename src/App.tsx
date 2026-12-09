import React, { useState } from 'react';
import {
  BarChart3,
  BookOpenCheck,
  FileCheck2,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  ScanLine,
  Shield,
  Sun,
  X,
} from 'lucide-react';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { AuthPortal } from './components/AuthPortal';
import { OverviewDashboard } from './components/OverviewDashboard';
import { OmrScannerStudio } from './components/OmrScannerStudio';
import { ExamKeyManager } from './components/ExamKeyManager';
import { ResultsDashboard } from './components/ResultsDashboard';
import { MarksheetCenter } from './components/MarksheetCenter';
import { AdminGovernance } from './components/AdminGovernance';
import type { UserRole } from './types/omr';

const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Administrator',
  exam_admin: 'Exam Administrator',
  examiner: 'Teacher / Examiner',
  student: 'Student',
};

const MainShell: React.FC = () => {
  const {
    mode,
    currentUser,
    darkMode,
    toggleDarkMode,
    logout,
    switchSandboxRole,
    toasts,
    dismissToast,
  } = useWorkspace();

  const [activeTab, setActiveTab] = useState<string>('overview');
  const [selectedMarksheetEvalId, setSelectedMarksheetEvalId] = useState<number | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (mode === 'unauthenticated' || !currentUser) {
    return (
      <>
        <AuthPortal />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const role = currentUser.role;
  const navItems = [
    { id: 'overview', label: 'Dashboard', icon: LayoutDashboard, roles: ['super_admin', 'exam_admin', 'examiner', 'student'] },
    { id: 'scanner', label: 'OMR Scanner', icon: ScanLine, roles: ['super_admin', 'exam_admin', 'examiner'] },
    { id: 'exams', label: 'Exams & Keys', icon: BookOpenCheck, roles: ['super_admin', 'exam_admin', 'examiner'] },
    { id: 'results', label: 'Student Results', icon: BarChart3, roles: ['super_admin', 'exam_admin', 'examiner', 'student'] },
    { id: 'marksheets', label: 'PDF Marksheets', icon: FileCheck2, roles: ['super_admin', 'exam_admin', 'examiner', 'student'] },
    { id: 'governance', label: 'Users & Audit', icon: Shield, roles: ['super_admin', 'exam_admin'] },
  ].filter((item) => item.roles.includes(role));

  const currentNav = navItems.find((n) => n.id === activeTab) ?? navItems[0];

  const handleOpenMarksheet = (evalId: number) => {
    setSelectedMarksheetEvalId(evalId);
    setActiveTab('marksheets');
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 no-print">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <img
            src="/src/assets/images/rju_university_seal_1796480797446.jpg"
            alt="RJU University Crest"
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded object-contain bg-white border border-slate-200 dark:border-slate-700"
          />
          <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            RJU Smart OMR
          </span>
        </div>

        <nav aria-label="Primary Sidebar Navigation" className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = currentNav.id === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#0F274A] dark:bg-blue-600 text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="text-xs">
            <div className="font-semibold text-slate-900 dark:text-white truncate">{currentUser.fullName}</div>
            <div className="text-slate-500 dark:text-slate-400 truncate">{ROLE_LABELS[role]}</div>
          </div>

          {mode === 'sandbox' && (
            <div>
              <label htmlFor="sandbox-role-switch" className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Preview Role
              </label>
              <select
                id="sandbox-role-switch"
                value={role}
                onChange={(e) => {
                  switchSandboxRole(e.target.value as UserRole);
                  setActiveTab('overview');
                }}
                className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="super_admin">Super Administrator</option>
                <option value="exam_admin">Exam Administrator</option>
                <option value="examiner">Teacher / Examiner</option>
                <option value="student">Student</option>
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={logout}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
              <span>RJU University</span>
              <span className="mx-2">/</span>
              <span className="text-slate-900 dark:text-white font-semibold">{currentNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              onClick={toggleDarkMode}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{darkMode ? 'Light' : 'Dark'}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {currentNav.id === 'overview' && <OverviewDashboard onNavigate={setActiveTab} />}
          {currentNav.id === 'scanner' && (
            <OmrScannerStudio onEvaluationDone={() => setActiveTab('results')} />
          )}
          {currentNav.id === 'exams' && <ExamKeyManager />}
          {currentNav.id === 'results' && (
            <ResultsDashboard onOpenMarksheet={handleOpenMarksheet} />
          )}
          {currentNav.id === 'marksheets' && (
            <MarksheetCenter initialEvaluationId={selectedMarksheetEvalId} />
          )}
          {currentNav.id === 'governance' && <AdminGovernance />}
        </main>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden bg-slate-950/50 flex">
          <div className="w-64 bg-white dark:bg-slate-900 h-full p-4 flex flex-col justify-between border-r border-slate-200 dark:border-slate-800">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-display font-bold text-slate-900 dark:text-white">RJU Smart OMR</span>
                <button type="button" aria-label="Close navigation menu" onClick={() => setMobileMenuOpen(false)}>
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = currentNav.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-semibold ${
                        active
                          ? 'bg-[#0F274A] dark:bg-blue-600 text-white'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                logout();
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-md border border-slate-200 dark:border-slate-700"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
};

const ToastStack: React.FC<{
  toasts: Array<{ id: number; type: 'success' | 'error' | 'info'; text: string }>;
  onDismiss: (id: number) => void;
}> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-4 right-4 z-50 space-y-2 max-w-sm no-print">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={`px-4 py-3 rounded-md border text-xs font-medium shadow-sm flex items-center justify-between gap-3 ${
            t.type === 'error'
              ? 'bg-red-50 dark:bg-red-950 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
              : t.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
          }`}
        >
          <span>{t.text}</span>
          <button type="button" onClick={() => onDismiss(t.id)} aria-label="Dismiss notification">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};

export default function App() {
  return (
    <WorkspaceProvider>
      <MainShell />
    </WorkspaceProvider>
  );
}
