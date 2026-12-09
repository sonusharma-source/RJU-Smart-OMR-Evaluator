import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, CheckCircle, FileUp, Sparkles, X } from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import { useWorkspace } from '../context/WorkspaceContext';
import { renderOmrSheetToCanvas } from '../engine/omrSheetCanvas';
import type { OmrSubmissionDto } from '../types/omr';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

async function decodeImageFileToPixels(file: File): Promise<Array<{ filename: string; dataUrl: string; pixels: Uint8ClampedArray; width: number; height: number }>> {
  const lower = file.name.toLowerCase();
  if (file.type === 'application/pdf' || lower.endsWith('.pdf')) {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const pages: Array<{ filename: string; dataUrl: string; pixels: Uint8ClampedArray; width: number; height: number }> = [];

    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const viewport = page.getViewport({ scale: 1.8 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d')!;
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      pages.push({
        filename: `${file.name}_p${p}.png`,
        dataUrl: canvas.toDataURL('image/png'),
        pixels: imgData.data,
        width: canvas.width,
        height: canvas.height,
      });
    }
    return pages;
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        resolve([
          {
            filename: file.name,
            dataUrl: String(reader.result),
            pixels: imgData.data,
            width: canvas.width,
            height: canvas.height,
          },
        ]);
      };
      img.onerror = () => reject(new Error(`Unable to decode image ${file.name}`));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error(`Unable to read file ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export const OmrScannerStudio: React.FC<{ onEvaluationDone: () => void }> = ({ onEvaluationDone }) => {
  const {
    examinations,
    templates,
    students,
    submissions,
    answerKeys,
    currentUser,
    scanOmrSheet,
    verifyAndEvaluateSubmission,
    notify,
  } = useWorkspace();

  const canUpload = currentUser?.role === 'super_admin' || currentUser?.role === 'exam_admin';
  const canVerify = canUpload || currentUser?.role === 'examiner';

  const [selectedExamId, setSelectedExamId] = useState<number>(examinations[0]?.id ?? 0);
  const [selectedSubId, setSelectedSubId] = useState<number>(submissions[0]?.id ?? 0);
  const [processingBatch, setProcessingBatch] = useState(false);

  const [matchedStudentId, setMatchedStudentId] = useState<number>(0);
  const [overrides, setOverrides] = useState<Record<number, string>>({});
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (!selectedExamId && examinations.length > 0) setSelectedExamId(examinations[0].id);
  }, [examinations, selectedExamId]);

  useEffect(() => {
    if (!selectedSubId && submissions.length > 0) {
      setSelectedSubId(submissions[0].id);
    }
  }, [submissions, selectedSubId]);

  const activeSub: OmrSubmissionDto | undefined = useMemo(
    () => submissions.find((s) => s.id === selectedSubId) ?? submissions[0],
    [selectedSubId, submissions]
  );

  useEffect(() => {
    if (activeSub) {
      setMatchedStudentId(activeSub.studentId ?? students[0]?.id ?? 0);
      const existingOv: Record<number, string> = {};
      for (const r of activeSub.recognizedAnswers) {
        if (r.isOverridden && r.manualOverrideOption) {
          existingOv[r.questionNumber] = r.manualOverrideOption;
        }
      }
      setOverrides(existingOv);
    }
  }, [activeSub, students]);

  const handleBatchUpload = async (files: FileList | null) => {
    if (!files || files.length === 0 || !selectedExamId) return;
    setProcessingBatch(true);
    try {
      let lastSub: OmrSubmissionDto | null = null;
      for (const file of Array.from(files)) {
        const decodedList = await decodeImageFileToPixels(file);
        for (const item of decodedList) {
          const sub = await scanOmrSheet({
            examinationId: selectedExamId,
            filename: item.filename,
            imageDataUrl: item.dataUrl,
            rgbaPixels: item.pixels,
            width: item.width,
            height: item.height,
          });
          if (sub) lastSub = sub;
        }
      }
      if (lastSub) setSelectedSubId(lastSub.id);
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Batch upload failed.');
    } finally {
      setProcessingBatch(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleScanSampleSheet = async () => {
    const exam = examinations.find((e) => e.id === selectedExamId) ?? examinations[0];
    if (!exam) return;
    setProcessingBatch(true);
    try {
      const targetStudent = students.find((s) => s.rollNumber === '240105') ?? students[students.length - 1];
      const key = answerKeys[exam.id] || {};
      const filled: Record<number, string[]> = {};
      for (let q = 1; q <= exam.totalQuestions; q++) {
        if (q === 7) filled[q] = ['A', 'C']; // intentional multi-mark
        else if (q === 12) filled[q] = []; // intentional blank
        else if (q === 15) filled[q] = [key[q] === 'A' ? 'B' : 'A']; // intentional wrong
        else filled[q] = [key[q] || 'A'];
      }

      const tpl = templates.find((t) => t.id === exam.templateId);
      const canvas = renderOmrSheetToCanvas({
        examTitle: exam.title,
        examCode: exam.examCode,
        totalQuestions: exam.totalQuestions,
        rollNumber: targetStudent?.rollNumber || '240105',
        filledAnswers: filled,
        tiltDegrees: 3.5,
        layout: tpl?.layoutConfig,
      });

      const ctx = canvas.getContext('2d')!;
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/png');

      const sub = await scanOmrSheet({
        examinationId: exam.id,
        filename: `${exam.examCode}_${targetStudent?.rollNumber || '240105'}_tilted_scan.png`,
        imageDataUrl: dataUrl,
        rgbaPixels: imgData.data,
        width: canvas.width,
        height: canvas.height,
      });
      if (sub) setSelectedSubId(sub.id);
    } finally {
      setProcessingBatch(false);
    }
  };

  const openCamera = async () => {
    setCameraError(null);
    setCameraOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      setCameraError('Camera access unavailable in this browser environment. Upload an image file or scan a test sheet.');
    }
  };

  const closeCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  const captureCameraFrame = async () => {
    if (!videoRef.current || !selectedExamId) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1000;
    canvas.height = video.videoHeight || 1400;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/png');
    closeCamera();
    const sub = await scanOmrSheet({
      examinationId: selectedExamId,
      filename: `camera_capture_${Date.now()}.png`,
      imageDataUrl: dataUrl,
      rgbaPixels: imgData.data,
      width: canvas.width,
      height: canvas.height,
    });
    if (sub) setSelectedSubId(sub.id);
  };

  const handleFinalize = async () => {
    if (!activeSub || !matchedStudentId) {
      notify('error', 'Select a matching student before finalizing evaluation.');
      return;
    }
    const res = await verifyAndEvaluateSubmission({
      submissionId: activeSub.id,
      studentId: matchedStudentId,
      overrides,
      reason: 'Reviewed in OMR Scanner Studio',
    });
    if (res) {
      onEvaluationDone();
    }
  };

  const activeExam = examinations.find((e) => e.id === activeSub?.examinationId);
  const optionList = ['A', 'B', 'C', 'D', 'E'].slice(0, activeExam?.optionsCount ?? 4);

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            OMR Sheet Scanner &amp; Verification Studio
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Batch upload JPG, PNG, or PDF answer sheets, scan via camera, inspect bubble confidence, and finalize results.
          </p>
        </div>

        {canUpload && (
          <div className="flex flex-wrap items-center gap-2.5">
            <label htmlFor="scan-exam-select" className="sr-only">
              Target Examination
            </label>
            <select
              id="scan-exam-select"
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(Number(e.target.value))}
              className="px-3 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            >
              {examinations.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.examCode} · {e.title}
                </option>
              ))}
            </select>

            <input
              ref={fileInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.pdf"
              multiple
              onChange={(e) => handleBatchUpload(e.target.files)}
              className="hidden"
              id="omr-file-upload"
            />
            <button
              type="button"
              disabled={processingBatch}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-[#0F274A] dark:bg-blue-600 text-white hover:bg-[#163769] dark:hover:bg-blue-500 whitespace-nowrap shrink-0"
            >
              <FileUp className="w-3.5 h-3.5" />
              <span>{processingBatch ? 'Processing...' : 'Upload JPG / PNG / PDF'}</span>
            </button>

            <button
              type="button"
              onClick={openCamera}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Camera Scan</span>
            </button>

            <button
              type="button"
              disabled={processingBatch}
              onClick={handleScanSampleSheet}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Scan Sample Tilted Sheet</span>
            </button>
          </div>
        )}
      </div>

      {/* Submission Queue & Side-by-Side Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Queue */}
        <div className="lg:col-span-3 space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Scanned Queue ({submissions.length})
          </h2>
          <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
            {submissions.map((sub) => {
              const selected = activeSub?.id === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSelectedSubId(sub.id)}
                  className={`w-full text-left p-3.5 rounded-lg border transition-colors ${
                    selected
                      ? 'border-blue-600 dark:border-blue-500 bg-blue-50/60 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                      Roll {sub.scannedRollNumber || 'Unknown'}
                    </span>
                    <span
                      className={`text-[11px] font-semibold ${
                        sub.status === 'evaluated'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : sub.status === 'needs_review'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-blue-700 dark:text-blue-400'
                      }`}
                    >
                      {sub.status === 'evaluated'
                        ? 'Evaluated'
                        : sub.status === 'needs_review'
                        ? 'Needs Review'
                        : 'Verified'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-400 truncate mt-1">
                    {sub.scannedStudentName || sub.originalFilename}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1">
                    Confidence: {Math.round(sub.overallConfidence * 100)}%
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Side-by-Side Sheet & Recognition Inspector */}
        <div className="lg:col-span-9">
          {activeSub ? (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    {activeSub.originalFilename}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Detected Roll: <span className="font-mono font-semibold">{activeSub.scannedRollNumber}</span> · Overall Confidence:{' '}
                    <span className="font-mono font-semibold">{Math.round(activeSub.overallConfidence * 100)}%</span>
                  </p>
                </div>

                {canVerify && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <label htmlFor="match-student-select" className="sr-only">
                      Match Student Record
                    </label>
                    <select
                      id="match-student-select"
                      value={matchedStudentId}
                      onChange={(e) => setMatchedStudentId(Number(e.target.value))}
                      className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                    >
                      {students.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.rollNumber} · {s.fullName}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleFinalize}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-emerald-700 hover:bg-emerald-800 text-white whitespace-nowrap shrink-0"
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                      <span>Finalize &amp; Evaluate</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                {/* Left: Scanned OMR Image Preview */}
                <div className="xl:col-span-5">
                  <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
                    Scanned OMR Sheet Image
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 overflow-hidden min-h-[340px] flex items-center justify-center p-2">
                    {activeSub.imageDataUrl ? (
                      <img
                        src={activeSub.imageDataUrl}
                        alt={`Scanned OMR sheet ${activeSub.originalFilename}`}
                        referrerPolicy="no-referrer"
                        className="max-h-[520px] w-auto object-contain rounded"
                      />
                    ) : (
                      <div className="text-center p-6 space-y-2 text-xs text-slate-500 dark:text-slate-400">
                        <p className="font-medium text-slate-700 dark:text-slate-300">
                          Seeded Submission Record
                        </p>
                        <p>
                          Use &ldquo;Scan Sample Tilted Sheet&rdquo; or upload a JPG/PNG/PDF sheet to inspect a live rasterized scan image side-by-side.
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right: Recognized Answers & Manual Correction */}
                <div className="xl:col-span-7 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                    <span className="font-semibold">Recognized Question Responses</span>
                    <span>Flagged items highlighted for examiner review</span>
                  </div>
                  <div className="max-h-[520px] overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800">
                    {activeSub.recognizedAnswers.map((rec) => {
                      const flagged = rec.classification === 'multiple' || rec.classification === 'uncertain';
                      const effectiveOpt =
                        overrides[rec.questionNumber] ??
                        (rec.isOverridden ? rec.manualOverrideOption : null) ??
                        (rec.classification === 'filled' ? rec.detectedOptions[0] : rec.classification === 'multiple' ? 'MULTI' : 'BLANK');

                      return (
                        <div
                          key={rec.questionNumber}
                          className={`px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                            flagged
                              ? 'bg-amber-50/80 dark:bg-amber-950/25'
                              : 'bg-white dark:bg-slate-900'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <span className="font-mono font-bold text-slate-800 dark:text-slate-200 w-8">
                              Q{String(rec.questionNumber).padStart(2, '0')}
                            </span>
                            <span
                              className={`font-semibold w-20 ${
                                rec.classification === 'filled'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : rec.classification === 'blank'
                                  ? 'text-slate-500 dark:text-slate-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              {rec.classification === 'filled'
                                ? `Filled (${rec.detectedOptions.join(',')})`
                                : rec.classification === 'blank'
                                ? 'Blank'
                                : rec.classification === 'multiple'
                                ? `Multi (${rec.detectedOptions.join(',')})`
                                : `Uncertain (${rec.detectedOptions.join(',') || '-'})`}
                            </span>
                            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {Math.round(rec.confidence * 100)}% conf
                            </span>
                          </div>

                          {canVerify && (
                            <div className="flex items-center gap-1.5">
                              <label htmlFor={`override-q-${rec.questionNumber}`} className="text-[11px] text-slate-500 dark:text-slate-400">
                                Final:
                              </label>
                              <select
                                id={`override-q-${rec.questionNumber}`}
                                value={effectiveOpt || 'BLANK'}
                                onChange={(e) =>
                                  setOverrides((prev) => ({ ...prev, [rec.questionNumber]: e.target.value }))
                                }
                                className="px-2 py-1 text-xs font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                              >
                                {optionList.map((o) => (
                                  <option key={o} value={o}>
                                    {o}
                                  </option>
                                ))}
                                <option value="BLANK">BLANK</option>
                                <option value="MULTI">MULTI</option>
                              </select>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-10 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center text-sm text-slate-500 dark:text-slate-400">
              No OMR sheets scanned yet. Upload a sheet or click &ldquo;Scan Sample Tilted Sheet&rdquo; to begin.
            </div>
          )}
        </div>
      </div>

      {/* Camera Modal */}
      {cameraOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Camera OMR Sheet Capture
              </h3>
              <button type="button" onClick={closeCamera} aria-label="Close camera modal" className="p-1 text-slate-500 hover:text-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            {cameraError ? (
              <div className="p-4 rounded bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-300">
                {cameraError}
              </div>
            ) : (
              <video ref={videoRef} autoPlay playsInline className="w-full rounded border border-slate-200 dark:border-slate-700 bg-black aspect-[3/4] object-cover" />
            )}
            <div className="flex items-center justify-end gap-2">
              <button type="button" onClick={closeCamera} className="px-4 py-2 text-xs font-medium rounded border border-slate-200 dark:border-slate-700">
                Cancel
              </button>
              {!cameraError && (
                <button type="button" onClick={captureCameraFrame} className="px-4 py-2 text-xs font-semibold rounded bg-[#0F274A] dark:bg-blue-600 text-white">
                  Capture &amp; Scan
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
