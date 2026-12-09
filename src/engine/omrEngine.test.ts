import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateAnswers, type RecognizedQuestionInput } from './evaluator';
import {
  CANONICAL_HEIGHT,
  CANONICAL_WIDTH,
  DEFAULT_TEMPLATE_LAYOUT,
  getCanonicalFiducials,
  getQuestionBubbleGrid,
  getRollNumberBubbleGrid,
  processOmrPixels,
} from './omrVision';
import { buildResultsCsv } from './exportUtils';

function drawFilledCircle(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  cx: number,
  cy: number,
  r: number,
  grayValue: number
) {
  for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(h - 1, Math.ceil(cy + r)); y++) {
    for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(w - 1, Math.ceil(cx + r)); x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r * r) {
        const idx = (y * w + x) * 4;
        rgba[idx] = grayValue;
        rgba[idx + 1] = grayValue;
        rgba[idx + 2] = grayValue;
        rgba[idx + 3] = 255;
      }
    }
  }
}

function drawCircleOutline(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  cx: number,
  cy: number,
  r: number
) {
  for (let y = Math.max(0, Math.floor(cy - r - 1)); y <= Math.min(h - 1, Math.ceil(cy + r + 1)); y++) {
    for (let x = Math.max(0, Math.floor(cx - r - 1)); x <= Math.min(w - 1, Math.ceil(cx + r + 1)); x++) {
      const dist = Math.hypot(x - cx, y - cy);
      if (Math.abs(dist - r) <= 1.1) {
        const idx = (y * w + x) * 4;
        rgba[idx] = 60;
        rgba[idx + 1] = 60;
        rgba[idx + 2] = 60;
        rgba[idx + 3] = 255;
      }
    }
  }
}

function buildSyntheticSheet(
  totalQuestions: number,
  answers: Record<number, string[]>,
  rollNumber: string,
  rotationRad = 0
) {
  const w = CANONICAL_WIDTH;
  const h = CANONICAL_HEIGHT;
  const base = new Uint8ClampedArray(w * h * 4);
  base.fill(255);

  const fid = getCanonicalFiducials(DEFAULT_TEMPLATE_LAYOUT);
  const fHalf = 12;
  for (const pt of [fid.topLeft, fid.topRight, fid.bottomLeft, fid.bottomRight]) {
    for (let y = Math.round(pt.y - fHalf); y <= Math.round(pt.y + fHalf); y++) {
      for (let x = Math.round(pt.x - fHalf); x <= Math.round(pt.x + fHalf); x++) {
        const idx = (y * w + x) * 4;
        base[idx] = 15;
        base[idx + 1] = 15;
        base[idx + 2] = 15;
      }
    }
  }

  const digits = rollNumber.padStart(6, '0').split('');
  for (const rb of getRollNumberBubbleGrid()) {
    if (digits[rb.colIndex] === String(rb.digit)) {
      drawFilledCircle(base, w, h, rb.cx, rb.cy, rb.radius, 18);
    } else {
      drawCircleOutline(base, w, h, rb.cx, rb.cy, rb.radius);
    }
  }

  for (const b of getQuestionBubbleGrid(totalQuestions, DEFAULT_TEMPLATE_LAYOUT)) {
    const sel = answers[b.questionNumber] ?? [];
    if (sel.includes(b.option)) {
      drawFilledCircle(base, w, h, b.cx, b.cy, b.radius, 18);
    } else {
      drawCircleOutline(base, w, h, b.cx, b.cy, b.radius);
    }
  }

  if (rotationRad === 0) return base;

  // Rotate around center to simulate skewed/tilted scan
  const rotated = new Uint8ClampedArray(w * h * 4);
  rotated.fill(240);
  const cx = w / 2;
  const cy = h / 2;
  const cos = Math.cos(-rotationRad);
  const sin = Math.sin(-rotationRad);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const sx = Math.round(cx + (dx * cos - dy * sin) / 0.92);
      const sy = Math.round(cy + (dx * sin + dy * cos) / 0.92);
      if (sx >= 0 && sx < w && sy >= 0 && sy < h) {
        const sIdx = (sy * w + sx) * 4;
        const dIdx = (y * w + x) * 4;
        rotated[dIdx] = base[sIdx];
        rotated[dIdx + 1] = base[sIdx + 1];
        rotated[dIdx + 2] = base[sIdx + 2];
        rotated[dIdx + 3] = 255;
      }
    }
  }
  return rotated;
}

test('evaluator computes exact positive, negative, blank, and percentage scores', () => {
  const key: Record<number, string> = {};
  for (let i = 1; i <= 100; i++) key[i] = 'A';

  const recognized: RecognizedQuestionInput[] = [];
  for (let i = 1; i <= 75; i++) {
    recognized.push({ questionNumber: i, detectedOptions: ['A'], classification: 'filled', confidence: 0.95 });
  }
  for (let i = 76; i <= 90; i++) {
    recognized.push({ questionNumber: i, detectedOptions: ['B'], classification: 'filled', confidence: 0.94 });
  }
  for (let i = 91; i <= 100; i++) {
    recognized.push({ questionNumber: i, detectedOptions: [], classification: 'blank', confidence: 0.96 });
  }

  const summary = evaluateAnswers(recognized, key, {
    totalQuestions: 100,
    marksPerCorrect: 1,
    negativeMarksPerWrong: 0.25,
    unansweredMarks: 0,
    multipleMarkPolicy: 'treat_as_wrong',
    passPercentage: 40,
  });

  assert.equal(summary.correctCount, 75);
  assert.equal(summary.wrongCount, 15);
  assert.equal(summary.unansweredCount, 10);
  assert.equal(summary.marksBeforeNegative, 75);
  assert.equal(summary.negativeMarks, 3.75);
  assert.equal(summary.finalMarks, 71.25);
  assert.equal(summary.maxMarks, 100);
  assert.equal(summary.percentage, 71.25);
  assert.equal(summary.resultStatus, 'PASS');
});

test('evaluator handles multiple-marked policies and manual overrides accurately', () => {
  const key: Record<number, string> = { 1: 'A', 2: 'B', 3: 'C', 4: 'D' };
  const recognized: RecognizedQuestionInput[] = [
    { questionNumber: 1, detectedOptions: ['A', 'B'], classification: 'multiple', confidence: 0.72 },
    {
      questionNumber: 2,
      detectedOptions: ['A', 'B'],
      classification: 'multiple',
      confidence: 0.7,
      isOverridden: true,
      manualOverrideOption: 'B',
    },
    { questionNumber: 3, detectedOptions: [], classification: 'blank', confidence: 0.95 },
    { questionNumber: 4, detectedOptions: ['A'], classification: 'filled', confidence: 0.9 },
  ];

  const zeroPolicy = evaluateAnswers(recognized, key, {
    totalQuestions: 4,
    marksPerCorrect: 2,
    negativeMarksPerWrong: 0.5,
    unansweredMarks: 0,
    multipleMarkPolicy: 'zero_marks',
    passPercentage: 40,
  });

  assert.equal(zeroPolicy.multipleMarkedCount, 1);
  assert.equal(zeroPolicy.correctCount, 1);
  assert.equal(zeroPolicy.wrongCount, 1);
  assert.equal(zeroPolicy.unansweredCount, 1);
  assert.equal(zeroPolicy.finalMarks, 1.5); // 2 - 0.5
  assert.equal(zeroPolicy.percentage, 18.75);
  assert.equal(zeroPolicy.resultStatus, 'FAIL');
});

test('omrVision detects fiducials, recovers 5-degree rotated sheet, reads roll number and filled/blank/multiple bubbles', () => {
  const answers: Record<number, string[]> = {
    1: ['A'],
    2: ['C'],
    3: ['B', 'D'], // multiple marked
    4: [], // blank
    5: ['D'],
  };
  const pixels = buildSyntheticSheet(20, answers, '240189', (5 * Math.PI) / 180);
  const scan = processOmrPixels(pixels, CANONICAL_WIDTH, CANONICAL_HEIGHT, 20, DEFAULT_TEMPLATE_LAYOUT);

  assert.equal(scan.boundaryDetected, true);
  assert.equal(scan.alignmentMode, 'perspective-fiducial');
  assert.equal(scan.scannedRollNumber, '240189');

  const q1 = scan.recognizedAnswers.find((q) => q.questionNumber === 1)!;
  const q2 = scan.recognizedAnswers.find((q) => q.questionNumber === 2)!;
  const q3 = scan.recognizedAnswers.find((q) => q.questionNumber === 3)!;
  const q4 = scan.recognizedAnswers.find((q) => q.questionNumber === 4)!;
  const q5 = scan.recognizedAnswers.find((q) => q.questionNumber === 5)!;

  assert.equal(q1.classification, 'filled');
  assert.deepEqual(q1.detectedOptions, ['A']);
  assert.equal(q2.classification, 'filled');
  assert.deepEqual(q2.detectedOptions, ['C']);
  assert.equal(q3.classification, 'multiple');
  assert.deepEqual(q3.detectedOptions.sort(), ['B', 'D']);
  assert.equal(q4.classification, 'blank');
  assert.equal(q5.classification, 'filled');
  assert.deepEqual(q5.detectedOptions, ['D']);
});

test('exportUtils sanitizes formula injection in CSV', () => {
  const csv = buildResultsCsv([
    {
      id: 1,
      submissionId: 1,
      examinationId: 1,
      examCode: 'CS-101',
      examTitle: 'Algorithms',
      academicYear: '2026',
      examDate: '2026-11-12',
      semester: 3,
      facultyName: 'Engineering',
      programName: 'B.Tech CS',
      studentId: 1,
      studentName: '=CMD()',
      rollNumber: '240001',
      registrationNumber: 'REG-1',
      totalQuestions: 10,
      correctCount: 8,
      wrongCount: 2,
      unansweredCount: 0,
      multipleMarkedCount: 0,
      marksBeforeNegative: 8,
      negativeMarks: 0.5,
      finalMarks: 7.5,
      maxMarks: 10,
      percentage: 75,
      resultStatus: 'PASS',
      finalizedAt: '2026-12-01T10:00:00.000Z',
    },
  ]);

  assert.ok(csv.includes("'=CMD()"));
});
