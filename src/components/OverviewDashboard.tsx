import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useWorkspace } from '../context/WorkspaceContext';

interface OverviewDashboardProps {
  onNavigate: (tab: string) => void;
}

export const OverviewDashboard: React.FC<OverviewDashboardProps> = ({ onNavigate }) => {
  const { examinations, results, submissions, currentUser, darkMode } = useWorkspace();

  const stats = useMemo(() => {
    const totalExams = examinations.length;
    const uniqueStudents = new Set(results.map((r) => r.studentId)).size;
    const totalScanned = submissions.length;
    const pendingReviews = submissions.filter((s) => s.status === 'needs_review' || s.status === 'processing').length;
    const completedEvaluations = results.length;
    const avgPercentage =
      results.length > 0
        ? Math.round((results.reduce((acc, r) => acc + r.percentage, 0) / results.length) * 100) / 100
        : 0;

    return {
      totalExams,
      uniqueStudents,
      totalScanned,
      pendingReviews,
      completedEvaluations,
      avgPercentage,
    };
  }, [examinations.length, results, submissions]);

  const distributionData = useMemo(() => {
    const buckets = [
      { range: '0-39%', count: 0, fill: '#DC2626' },
      { range: '40-59%', count: 0, fill: '#D97706' },
      { range: '60-79%', count: 0, fill: '#2563EB' },
      { range: '80-100%', count: 0, fill: '#16A34A' },
    ];
    for (const r of results) {
      if (r.percentage < 40) buckets[0].count++;
      else if (r.percentage < 60) buckets[1].count++;
      else if (r.percentage < 80) buckets[2].count++;
      else buckets[3].count++;
    }
    return buckets;
  }, [results]);

  const examStatsData = useMemo(() => {
    return examinations.map((exam) => {
      const examResults = results.filter((r) => r.examinationId === exam.id);
      const avgPct =
        examResults.length > 0
          ? Math.round((examResults.reduce((s, r) => s + r.percentage, 0) / examResults.length) * 10) / 10
          : 0;
      const correctSum = examResults.reduce((s, r) => s + r.correctCount, 0);
      const wrongSum = examResults.reduce((s, r) => s + r.wrongCount, 0);
      const blankSum = examResults.reduce((s, r) => s + r.unansweredCount, 0);
      return {
        code: exam.examCode,
        avgPct,
        correct: correctSum,
        wrong: wrongSum,
        blank: blankSum,
      };
    });
  }, [examinations, results]);

  const axisColor = darkMode ? '#94A3B8' : '#475569';
  const gridColor = darkMode ? '#1E293B' : '#E2E8F0';
  const isStudent = currentUser?.role === 'student';

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {isStudent ? 'My Examination Summary' : 'University Examination Overview'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            RJU University OMR evaluation metrics, accuracy diagnostics, and examination performance.
          </p>
        </div>
        {!isStudent && (
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('scanner')}
              className="px-4 py-2 text-xs font-semibold rounded-md bg-[#0F274A] dark:bg-blue-600 text-white hover:bg-[#163769] dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
            >
              Scan OMR Sheets
            </button>
            <button
              type="button"
              onClick={() => onNavigate('results')}
              className="px-4 py-2 text-xs font-semibold rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              View Results
            </button>
          </div>
        )}
      </div>

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Examinations</div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {stats.totalExams}
          </div>
        </div>
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Students Evaluated</div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {stats.uniqueStudents}
          </div>
        </div>
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">OMR Sheets Scanned</div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {isStudent ? stats.completedEvaluations : stats.totalScanned}
          </div>
        </div>
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Pending Verification</div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {isStudent ? 0 : stats.pendingReviews}
          </div>
        </div>
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Completed Evaluations</div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
            {stats.completedEvaluations}
          </div>
        </div>
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Average Score</div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-blue-700 dark:text-blue-400">
            {stats.avgPercentage.toFixed(1)}%
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Student Performance Distribution
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
            Score bracket distribution across evaluated submissions
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={distributionData} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis dataKey="range" stroke={axisColor} tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} stroke={axisColor} tick={{ fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: darkMode ? '#0F172A' : '#FFFFFF',
                    borderColor: darkMode ? '#334155' : '#E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" name="Students" radius={[4, 4, 0, 0]}>
                  {distributionData.map((entry) => (
                    <Cell key={entry.range} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Correct vs Incorrect vs Unanswered Breakdown
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
            Aggregated response accuracy by examination code
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={examStatsData} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis dataKey="code" stroke={axisColor} tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} stroke={axisColor} tick={{ fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: darkMode ? '#0F172A' : '#FFFFFF',
                    borderColor: darkMode ? '#334155' : '#E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="correct" name="Correct" fill="#16A34A" radius={[3, 3, 0, 0]} />
                <Bar dataKey="wrong" name="Wrong" fill="#DC2626" radius={[3, 3, 0, 0]} />
                <Bar dataKey="blank" name="Blank" fill="#94A3B8" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Evaluations Table */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Recent Evaluated Results
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('marksheets')}
            className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
          >
            Open Marksheet Center
          </button>
        </div>
        {results.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No evaluations finalized yet. Scan and verify OMR sheets to populate student results.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3">Student Name</th>
                  <th className="px-4 py-3">Roll No</th>
                  <th className="px-4 py-3">Examination</th>
                  <th className="px-4 py-3 text-right">Correct / Wrong / Blank</th>
                  <th className="px-4 py-3 text-right">Final Marks</th>
                  <th className="px-4 py-3 text-right">Percentage</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {results.slice(0, 6).map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">{r.studentName}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">{r.rollNumber}</td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                      {r.examCode} · {r.examTitle}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                      {r.correctCount} / {r.wrongCount} / {r.unansweredCount}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {r.finalMarks.toFixed(2)} / {r.maxMarks.toFixed(0)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-blue-700 dark:text-blue-400">
                      {r.percentage.toFixed(2)}%
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
