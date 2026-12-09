import {
  CANONICAL_HEIGHT,
  CANONICAL_WIDTH,
  DEFAULT_TEMPLATE_LAYOUT,
  getCanonicalFiducials,
  getQuestionBubbleGrid,
  getRollNumberBubbleGrid,
} from './omrVision.ts';
import type { OmrLayoutConfig } from '../types/omr.ts';

export interface SampleSheetOptions {
  examTitle: string;
  examCode: string;
  totalQuestions: number;
  rollNumber?: string;
  filledAnswers?: Record<number, string[]>; // e.g. { 1: ['A'], 2: ['B', 'C'] }
  tiltDegrees?: number;
  layout?: OmrLayoutConfig;
}

export function renderOmrSheetToCanvas(opts: SampleSheetOptions): HTMLCanvasElement {
  const layout = opts.layout ?? DEFAULT_TEMPLATE_LAYOUT;
  const baseCanvas = document.createElement('canvas');
  baseCanvas.width = CANONICAL_WIDTH;
  baseCanvas.height = CANONICAL_HEIGHT;
  const ctx = baseCanvas.getContext('2d')!;

  // White paper background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, CANONICAL_WIDTH, CANONICAL_HEIGHT);

  // Outer border
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, CANONICAL_WIDTH - 48, CANONICAL_HEIGHT - 48);

  // 4 Solid Fiducial Squares for CV corner & homography detection
  const fiducials = getCanonicalFiducials(layout);
  const fSize = 24;
  ctx.fillStyle = '#0F172A';
  for (const pt of [fiducials.topLeft, fiducials.topRight, fiducials.bottomLeft, fiducials.bottomRight]) {
    ctx.fillRect(pt.x - fSize / 2, pt.y - fSize / 2, fSize, fSize);
  }

  // Header metadata block
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('RJU UNIVERSITY · OFFICIAL OMR ANSWER SHEET', 84, 72);

  ctx.fillStyle = '#334155';
  ctx.font = '600 16px sans-serif';
  ctx.fillText(`${opts.examTitle} (${opts.examCode})`, 84, 102);

  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(84, 122, 480, 175);
  ctx.fillStyle = '#475569';
  ctx.font = '14px sans-serif';
  ctx.fillText('Candidate Name: _____________________________________', 100, 158);
  ctx.fillText('Registration No: _____________________________________', 100, 198);
  ctx.fillText('Program & Sem:  _____________________________________', 100, 238);
  ctx.fillText('Invigilator Sign: _____________________________________', 100, 278);

  // Roll Number Bubble Matrix (6 columns x digits 0-9)
  ctx.strokeRect(600, 88, 320, 224);
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('ROLL NUMBER (DARKEN BUBBLES)', 636, 108);

  const rollDigits = (opts.rollNumber ?? '').padStart(6, '0').slice(-6).split('');
  const rollGrid = getRollNumberBubbleGrid();

  for (const b of rollGrid) {
    const isFilled = opts.rollNumber && rollDigits[b.colIndex] === String(b.digit);
    ctx.beginPath();
    ctx.arc(b.cx, b.cy, b.radius, 0, Math.PI * 2);
    if (isFilled) {
      ctx.fillStyle = '#0F172A';
      ctx.fill();
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#64748B';
      ctx.font = '9px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(b.digit), b.cx, b.cy + 0.5);
    }
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // Section divider
  const divY = Math.round(CANONICAL_HEIGHT * layout.headerFraction);
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, divY);
  ctx.lineTo(CANONICAL_WIDTH - 64, divY);
  ctx.stroke();

  // Question Bubbles
  const bubbles = getQuestionBubbleGrid(opts.totalQuestions, layout);
  const seenQuestions = new Set<number>();

  for (const b of bubbles) {
    if (!seenQuestions.has(b.questionNumber)) {
      seenQuestions.add(b.questionNumber);
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${String(b.questionNumber).padStart(2, '0')}.`, b.cx - 22, b.cy + 1);
    }

    const selected = opts.filledAnswers?.[b.questionNumber] ?? [];
    const isFilled = selected.includes(b.option);

    ctx.beginPath();
    ctx.arc(b.cx, b.cy, b.radius, 0, Math.PI * 2);
    if (isFilled) {
      ctx.fillStyle = '#0F172A';
      ctx.fill();
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#64748B';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.option, b.cx, b.cy + 0.5);
    }
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  if (opts.tiltDegrees && Math.abs(opts.tiltDegrees) > 0.05) {
    const outCanvas = document.createElement('canvas');
    outCanvas.width = CANONICAL_WIDTH;
    outCanvas.height = CANONICAL_HEIGHT;
    const octx = outCanvas.getContext('2d')!;
    octx.fillStyle = '#E2E8F0';
    octx.fillRect(0, 0, CANONICAL_WIDTH, CANONICAL_HEIGHT);
    octx.translate(CANONICAL_WIDTH / 2, CANONICAL_HEIGHT / 2);
    octx.rotate((opts.tiltDegrees * Math.PI) / 180);
    octx.scale(0.92, 0.92);
    octx.drawImage(baseCanvas, -CANONICAL_WIDTH / 2, -CANONICAL_HEIGHT / 2);
    return outCanvas;
  }

  return baseCanvas;
}
