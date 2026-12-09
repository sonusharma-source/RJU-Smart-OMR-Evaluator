import React, { useMemo, useState } from 'react';
import { Download, Eye, Printer, Search, X } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { buildResultsCsv, buildResultsXlsxBuffer } from '../engine/exportUtils';
import type { EvaluationResultDto } from '../types/omr';

interface ResultsDashboardProps {
  onOpenMarksheet: (evaluationId: number) => void;
}

export const ResultsDashboard: React.FC<ResultsDashboardProps> = ({ onOpenMarksheet }) => {
  const { results, examinations, faculties, currentUser, notify } = useWorkspace();

  const [searchQuery, setSearchQuery] = useState('');
  const [examFilter, setExamFilter] = useState<string>('all');
  const [facultyFilter, setFacultyFilter] = useState<string>('all');
  const [semesterFilter, setSemesterFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'percentage_desc' | 'percentage_asc' | 'marks_desc' | 'roll_asc'>('percentage_desc');
  const [detailResult, setDetailResult] = useState<EvaluationResultDto | null>(null);

  const isStudent = currentUser?.role === 'student';

  const visibleBaseResults = useMemo(() => {
    if (!isStudent) return results;
    if (currentUser?.studentId) {
      return results.filter((r) => r.studentId === currentUser.studentId);
    }
    return results.slice(0, 1);
  }, [currentUser?.studentId, isStudent, results]);

  const filteredResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visibleBaseResults
      .filter((r) => {
        if (examFilter !== 'all' && String(r.examinationId) !== examFilter) return false;
        if (facultyFilter !== 'all' && r.facultyName !== facultyFilter) return false;
        if (semesterFilter !== 'all' && String(r.semester) !== semesterFilter) return false;
        if (q) {
          return (
            r.studentName.toLowerCase().includes(q) ||
            r.rollNumber.toLowerCase().includes(q) ||
            r.registrationNumber.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'percentage_desc') return b.percentage - a.percentage;
        if (sortBy === 'percentage_asc') return a.percentage - b.percentage;
        if (sortBy === 'marks_desc') return b.finalMarks - a.finalMarks;
        return a.rollNumber.localeCompare(b.rollNumber);
      });
  }, [examFilter, facultyFilter, searchQuery, semesterFilter, sortBy, visibleBaseResults]);

  const classStats = useMemo(() => {
    if (filteredResults.length === 0) {
      return { count: 0, highest: 0, average: 0, passRate: 0 };
    }
    const highest = Math.max(...filteredResults.map((r) => r.percentage));
    const average = filteredResults.reduce((s, r) => s + r.percentage, 0) / filteredResults.length;
    const passed = filteredResults.filter((r) => r.resultStatus === 'PASS').length;
    return {
      count: filteredResults.length,
      highest: Math.round(highest * 100) / 100,
      average: Math.round(average * 100) / 100,
      passRate: Math.round((passed / filteredResults.length) * 1000) / 10,
    };
  }, [filteredResults]);

  const handleExportCsv = () => {
    const csv = buildResultsCsv(filteredResults);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `RJU_OMR_Results_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    notify('success', `Exported ${filteredResults.length} records to CSV.`);
  };

  const handleExportExcel = async () => {
    const buffer = await buildResultsXlsxBuffer(filteredResults);
    const blob = new Blob([buffer as BlobPart], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `RJU_OMR_Results_${new Date().toISOString().slice(0, 10)}.xlsx`;
    link.click();
    URL.revokeObjectURL(url);
    notify('success', `Exported ${filteredResults.length} records to Excel (.xlsx).`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {isStudent ? 'My Examination Results' : 'Student Result Dashboard'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Search, filter, inspect question-level evaluations, and export official examination reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Excel</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-[#0F274A] dark:bg-blue-600 text-white hover:bg-[#163769] dark:hover:bg-blue-500 whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Table</span>
          </button>
        </div>
      </div>

      {/* Class-Level Statistics Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Matching Results</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-white">{classStats.count}</div>
        </div>
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Highest Percentage</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
            {classStats.highest.toFixed(2)}%
          </div>
        </div>
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Class Average</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-blue-700 dark:text-blue-400">
            {classStats.average.toFixed(2)}%
          </div>
        </div>
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs text-slate-500 dark:text-slate-400">Pass Rate</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-white">
            {classStats.passRate.toFixed(1)}%
          </div>
        </div>
      </div>

      {/* Filters & Search */}
      {!isStudent && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 no-print">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <label htmlFor="result-search" className="sr-only">
              Search students by name or roll number
            </label>
            <input
              id="result-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search student name or roll number..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label htmlFor="filter-exam" className="sr-only">
              Filter by Examination
            </label>
            <select
              id="filter-exam"
              value={examFilter}
              onChange={(e) => setExamFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            >
              <option value="all">All Examinations</option>
              {examinations.map((e) => (
                <option key={e.id} value={String(e.id)}>
                  {e.examCode} · {e.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-faculty" className="sr-only">
              Filter by Faculty
            </label>
            <select
              id="filter-faculty"
              value={facultyFilter}
              onChange={(e) => setFacultyFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            >
              <option value="all">All Faculties</option>
              {faculties.map((f) => (
                <option key={f.id} value={f.name}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-2">
            <label htmlFor="filter-sem" className="sr-only">
              Semester
            </label>
            <select
              id="filter-sem"
              value={semesterFilter}
              onChange={(e) => setSemesterFilter(e.target.value)}
              className="w-1/2 px-2 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            >
              <option value="all">All Sem</option>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                <option key={s} value={String(s)}>
                  Sem {s}
                </option>
              ))}
            </select>
            <label htmlFor="sort-results" className="sr-only">
              Sort results
            </label>
            <select
              id="sort-results"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="w-1/2 px-2 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            >
              <option value="percentage_desc">% High-Low</option>
              <option value="percentage_asc">% Low-High</option>
              <option value="marks_desc">Marks High</option>
              <option value="roll_asc">Roll No</option>
            </select>
          </div>
        </div>
      )}

      {/* Results Table */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {filteredResults.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No matching student results found. Adjust your filters or finalize pending OMR evaluations.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-3.5 py-3">Student Name</th>
                  <th className="px-3.5 py-3">Roll No</th>
                  <th className="px-3.5 py-3">Reg. No</th>
                  <th className="px-3.5 py-3 text-right">Total Q</th>
                  <th className="px-3.5 py-3 text-right">Correct</th>
                  <th className="px-3.5 py-3 text-right">Wrong</th>
                  <th className="px-3.5 py-3 text-right">Blank</th>
                  <th className="px-3.5 py-3 text-right">Negative</th>
                  <th className="px-3.5 py-3 text-right">Final Marks</th>
                  <th className="px-3.5 py-3 text-right">Percentage</th>
                  <th className="px-3.5 py-3">Status</th>
                  <th className="px-3.5 py-3 text-right no-print">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredResults.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="px-3.5 py-3">
                      <div className="font-semibold text-slate-900 dark:text-white">{r.studentName}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {r.examCode} · Sem {r.semester}
                      </div>
                    </td>
                    <td className="px-3.5 py-3 font-mono text-slate-700 dark:text-slate-300">{r.rollNumber}</td>
                    <td className="px-3.5 py-3 font-mono text-slate-500 dark:text-slate-400">{r.registrationNumber}</td>
                    <td className="px-3.5 py-3 text-right font-mono tabular-nums">{r.totalQuestions}</td>
                    <td className="px-3.5 py-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {r.correctCount}
                    </td>
                    <td className="px-3.5 py-3 text-right font-mono tabular-nums text-red-600 dark:text-red-400">
                      {r.wrongCount}
                    </td>
                    <td className="px-3.5 py-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {r.unansweredCount}
                    </td>
                    <td className="px-3.5 py-3 text-right font-mono tabular-nums text-red-600 dark:text-red-400">
                      −{r.negativeMarks.toFixed(2)}
                    </td>
                    <td className="px-3.5 py-3 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                      {r.finalMarks.toFixed(2)} / {r.maxMarks.toFixed(0)}
                    </td>
                    <td className="px-3.5 py-3 text-right font-mono font-bold tabular-nums text-blue-700 dark:text-blue-400">
                      {r.percentage.toFixed(2)}%
                    </td>
                    <td className="px-3.5 py-3 font-semibold">
                      <span
                        className={
                          r.resultStatus === 'PASS'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }
                      >
                        {r.resultStatus}
                      </span>
                    </td>
                    <td className="px-3.5 py-3 text-right no-print">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setDetailResult(r)}
                          className="text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 font-medium whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5 inline mr-1" />
                          Details
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenMarksheet(r.id)}
                          className="text-blue-700 dark:text-blue-400 hover:underline font-semibold whitespace-nowrap"
                        >
                          Marksheet
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Individual Breakdown Modal */}
      {detailResult && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-3xl rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {detailResult.studentName} · Roll {detailResult.rollNumber}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {detailResult.examCode} · {detailResult.examTitle} · Final Score: {detailResult.finalMarks.toFixed(2)} /{' '}
                  {detailResult.maxMarks.toFixed(0)} ({detailResult.percentage.toFixed(2)}%)
                </p>
              </div>
              <button
                type="button"
                aria-label="Close result breakdown"
                onClick={() => setDetailResult(null)}
                className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              {(detailResult.questionBreakdown ?? []).map((q) => (
                <div
                  key={q.questionNumber}
                  className={`p-2.5 rounded border ${
                    q.outcome === 'correct'
                      ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30'
                      : q.outcome === 'wrong'
                      ? 'border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono font-semibold">
                    <span>Q{String(q.questionNumber).padStart(2, '0')}</span>
                    <span>{q.marksAwarded >= 0 ? `+${q.marksAwarded}` : q.marksAwarded}</span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    Selected: <strong>{q.selectedOption ?? 'Blank'}</strong> · Key: <strong>{q.correctOption ?? '-'}</strong>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDetailResult(null)}
                className="px-4 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = detailResult.id;
                  setDetailResult(null);
                  onOpenMarksheet(id);
                }}
                className="px-4 py-2 text-xs font-semibold rounded-md bg-[#0F274A] dark:bg-blue-600 text-white"
              >
                Open PDF Marksheet
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
