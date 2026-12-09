import React, { useEffect, useState } from 'react';
import { Archive, Download, Printer, RefreshCw } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { generateMarksheetPdf, generateMarksheetsZip } from '../engine/pdfMarksheet';

interface MarksheetCenterProps {
  initialEvaluationId?: number | null;
}

async function fetchSealBytes(): Promise<Uint8Array | null> {
  try {
    const res = await fetch('/src/assets/images/rju_university_seal_1796480797446.jpg');
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

export const MarksheetCenter: React.FC<MarksheetCenterProps> = ({ initialEvaluationId }) => {
  const { results, currentUser, mode, getAuthToken, regenerateMarksheet, notify } = useWorkspace();
  const isStudent = currentUser?.role === 'student';
  const canAdminister = currentUser?.role === 'super_admin' || currentUser?.role === 'exam_admin';

  const visibleResults = isStudent && currentUser?.studentId
    ? results.filter((r) => r.studentId === currentUser.studentId)
    : results;

  const [selectedId, setSelectedId] = useState<number>(initialEvaluationId || visibleResults[0]?.id || 0);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (initialEvaluationId) {
      setSelectedId(initialEvaluationId);
    } else if (!selectedId && visibleResults.length > 0) {
      setSelectedId(visibleResults[0].id);
    }
  }, [initialEvaluationId, selectedId, visibleResults]);

  const activeResult = visibleResults.find((r) => r.id === selectedId) ?? visibleResults[0];

  const handleDownloadPdf = async () => {
    if (!activeResult) return;
    setDownloading(true);
    try {
      let pdfBytes: Uint8Array;
      if (mode === 'cloudsql') {
        const token = await getAuthToken();
        const res = await fetch(`/api/results/${activeResult.id}/pdf`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) throw new Error('Server PDF generation failed');
        pdfBytes = new Uint8Array(await res.arrayBuffer());
      } else {
        const seal = await fetchSealBytes();
        pdfBytes = await generateMarksheetPdf(activeResult, seal);
      }

      const blob = new Blob([pdfBytes as BlobPart], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${activeResult.examCode}_${activeResult.rollNumber}_Marksheet.pdf`;
      link.click();
      URL.revokeObjectURL(url);
      notify('success', `Downloaded official PDF marksheet for ${activeResult.studentName}.`);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'PDF download failed.');
    } finally {
      setDownloading(false);
    }
  };

  const handleDownloadAllZip = async () => {
    if (visibleResults.length === 0) return;
    setDownloading(true);
    try {
      let zipBytes: Uint8Array;
      if (mode === 'cloudsql') {
        const token = await getAuthToken();
        const res = await fetch('/api/results/bulk-zip', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ evaluationIds: visibleResults.map((r) => r.id) }),
        });
        if (!res.ok) throw new Error('Bulk ZIP generation failed');
        zipBytes = new Uint8Array(await res.arrayBuffer());
      } else {
        const seal = await fetchSealBytes();
        zipBytes = await generateMarksheetsZip(visibleResults, seal);
      }

      const blob = new Blob([zipBytes as BlobPart], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `RJU_Marksheets_Batch_${new Date().toISOString().slice(0, 10)}.zip`;
      link.click();
      URL.revokeObjectURL(url);
      notify('success', `Bundled ${visibleResults.length} marksheets into ZIP archive.`);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'ZIP generation failed.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 no-print">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            PDF Marksheet Generation Center
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Preview, print, regenerate, and download official RJU University A4 PDF marksheets individually or in bulk ZIP.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isStudent && visibleResults.length > 0 && (
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadAllZip}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Archive className="w-3.5 h-3.5" />
              <span>Download All ({visibleResults.length}) ZIP</span>
            </button>
          )}
          {activeResult && canAdminister && (
            <button
              type="button"
              onClick={() => regenerateMarksheet(activeResult.id, 'Authorized regeneration')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Regenerate Version</span>
            </button>
          )}
          {activeResult && (
            <>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>
              <button
                type="button"
                disabled={downloading}
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#0F274A] dark:bg-blue-600 text-white hover:bg-[#163769] dark:hover:bg-blue-500 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{downloading ? 'Generating...' : 'Download Official PDF'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Student List */}
        {!isStudent && (
          <div className="lg:col-span-3 space-y-2 no-print">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Evaluated Candidates ({visibleResults.length})
            </h2>
            <div className="space-y-2 max-h-[680px] overflow-y-auto pr-1">
              {visibleResults.map((r) => {
                const selected = activeResult?.id === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedId(r.id)}
                    className={`w-full text-left p-3.5 rounded-lg border transition-colors ${
                      selected
                        ? 'border-blue-600 dark:border-blue-500 bg-blue-50/60 dark:bg-blue-950/30'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">{r.rollNumber}</span>
                      <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
                        {r.percentage.toFixed(1)}%
                      </span>
                    </div>
                    <div className="text-xs font-medium text-slate-800 dark:text-slate-200 mt-1">{r.studentName}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{r.examCode}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Official A4 University Marksheet Sheet Preview */}
        <div className={isStudent ? 'lg:col-span-12' : 'lg:col-span-9'}>
          {activeResult ? (
            <div className="bg-white text-slate-900 border-2 border-[#0F274A] p-6 sm:p-10 rounded shadow-sm max-w-[820px] mx-auto space-y-6">
              {/* Institutional Frame Header */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-5 border-b-2 border-[#0F274A]">
                <img
                  src="/src/assets/images/rju_university_seal_1796480797446.jpg"
                  alt="RJU University Official Seal"
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 object-contain shrink-0"
                />
                <div className="flex-1">
                  <h2 className="font-display text-2xl font-bold tracking-tight text-[#0F274A]">
                    RJU UNIVERSITY
                  </h2>
                  <p className="text-xs font-semibold tracking-wider text-[#9A7422]">
                    OFFICE OF THE CONTROLLER OF EXAMINATIONS · OFFICIAL OMR MARKSHEET
                  </p>
                  <p className="text-sm font-semibold text-slate-800 mt-1">
                    {activeResult.examTitle} ({activeResult.examCode})
                  </p>
                  <p className="text-xs text-slate-600">
                    Academic Year: {activeResult.academicYear} · {activeResult.facultyName} · Semester {activeResult.semester}
                  </p>
                </div>
                <div className="text-left sm:text-right text-xs font-mono text-slate-600">
                  <div>{activeResult.marksheetNumber || `RJU-${activeResult.examCode}-${activeResult.rollNumber}`}</div>
                  <div>Exam Date: {activeResult.examDate}</div>
                </div>
              </div>

              {/* Candidate Information */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 p-4 rounded text-xs">
                <div>
                  <span className="text-slate-500">Student Name:</span>{' '}
                  <strong className="text-slate-900">{activeResult.studentName}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Roll Number:</span>{' '}
                  <strong className="font-mono text-[#0F274A]">{activeResult.rollNumber}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Program:</span>{' '}
                  <strong className="text-slate-900">{activeResult.programName}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Registration No:</span>{' '}
                  <strong className="font-mono text-slate-900">{activeResult.registrationNumber}</strong>
                </div>
              </div>

              {/* Examination Performance Table */}
              <div>
                <h3 className="text-xs font-bold tracking-wider text-[#0F274A] mb-2">
                  EXAMINATION PERFORMANCE
                </h3>
                <table className="w-full text-xs border border-slate-200">
                  <thead className="bg-[#0F274A] text-white">
                    <tr>
                      <th className="px-3.5 py-2 text-left">Description</th>
                      <th className="px-3.5 py-2 text-right">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    <tr>
                      <td className="px-3.5 py-2">Total Questions</td>
                      <td className="px-3.5 py-2 text-right font-mono">{activeResult.totalQuestions}</td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2">Correct Answers</td>
                      <td className="px-3.5 py-2 text-right font-mono text-emerald-700 font-semibold">
                        {activeResult.correctCount}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2">Wrong Answers</td>
                      <td className="px-3.5 py-2 text-right font-mono text-red-600 font-semibold">
                        {activeResult.wrongCount}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2">Unanswered</td>
                      <td className="px-3.5 py-2 text-right font-mono">{activeResult.unansweredCount}</td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2">Marks Before Negative Marking</td>
                      <td className="px-3.5 py-2 text-right font-mono">{activeResult.marksBeforeNegative.toFixed(2)}</td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2">Negative Marks</td>
                      <td className="px-3.5 py-2 text-right font-mono text-red-600">
                        {activeResult.negativeMarks.toFixed(2)}
                      </td>
                    </tr>
                    <tr className="bg-slate-50 font-bold">
                      <td className="px-3.5 py-2">Final Marks</td>
                      <td className="px-3.5 py-2 text-right font-mono text-[#0F274A]">
                        {activeResult.finalMarks.toFixed(2)}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2">Full Marks</td>
                      <td className="px-3.5 py-2 text-right font-mono">{activeResult.maxMarks.toFixed(2)}</td>
                    </tr>
                    <tr className="bg-slate-50 font-bold">
                      <td className="px-3.5 py-2">Percentage</td>
                      <td className="px-3.5 py-2 text-right font-mono text-[#0F274A]">
                        {activeResult.percentage.toFixed(2)}%
                      </td>
                    </tr>
                    <tr className={activeResult.resultStatus === 'PASS' ? 'bg-emerald-50' : 'bg-red-50'}>
                      <td className="px-3.5 py-2 font-bold">Result Status</td>
                      <td
                        className={`px-3.5 py-2 text-right font-bold ${
                          activeResult.resultStatus === 'PASS' ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {activeResult.resultStatus}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Question-Wise Grid */}
              <div>
                <h3 className="text-xs font-bold tracking-wider text-[#0F274A] mb-2">
                  QUESTION-WISE EVALUATION
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px] font-mono">
                  {(activeResult.questionBreakdown ?? []).map((q) => (
                    <div
                      key={q.questionNumber}
                      className={`px-2 py-1 border rounded flex items-center justify-between ${
                        q.outcome === 'correct'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : q.outcome === 'wrong'
                          ? 'bg-red-50 border-red-200 text-red-800'
                          : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      <span>Q{String(q.questionNumber).padStart(2, '0')}</span>
                      <span>
                        {q.selectedOption ?? '-'}/{q.correctOption ?? '-'}
                      </span>
                      <span className="font-bold">
                        {q.outcome === 'correct' ? 'OK' : q.outcome === 'wrong' ? 'X' : '--'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Footer & Signature */}
              <div className="pt-8 border-t border-slate-200 flex flex-col sm:flex-row sm:items-end justify-between gap-6 text-xs">
                <div className="text-slate-600 space-y-1">
                  <div>Evaluated: {new Date(activeResult.finalizedAt).toISOString().slice(0, 10)}</div>
                  <div>RJU University · Official Automated Examination Record</div>
                </div>
                <div className="text-right">
                  <div className="w-48 border-b border-slate-800 mb-1 ml-auto" />
                  <div className="font-bold text-[#0F274A]">Controller of Examinations</div>
                  <div className="text-[11px] text-slate-500">RJU University</div>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-10 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center text-sm text-slate-500 dark:text-slate-400">
              No finalized evaluations available to generate marksheets.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
