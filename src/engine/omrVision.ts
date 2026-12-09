import type { BubbleClassification, OmrLayoutConfig, RecognizedAnswerDto } from '../types/omr.ts';

export interface Point2D {
  x: number;
  y: number;
}

export interface CornerPoints {
  topLeft: Point2D;
  topRight: Point2D;
  bottomLeft: Point2D;
  bottomRight: Point2D;
}

export interface OmrScanOutput {
  canonicalWidth: number;
  canonicalHeight: number;
  boundaryDetected: boolean;
  alignmentMode: 'perspective-fiducial' | 'normalized-fallback';
  detectedCorners: CornerPoints | null;
  otsuThreshold: number;
  overallConfidence: number;
  needsReviewCount: number;
  scannedRollNumber: string;
  recognizedAnswers: RecognizedAnswerDto[];
  warpedGrayPixels: Uint8Array;
}

export const CANONICAL_WIDTH = 1000;
export const CANONICAL_HEIGHT = 1400;

export const DEFAULT_TEMPLATE_LAYOUT: OmrLayoutConfig = {
  aspectRatio: CANONICAL_WIDTH / CANONICAL_HEIGHT,
  headerFraction: 0.24,
  columns: 4,
  questionsPerColumn: 25,
  options: ['A', 'B', 'C', 'D'],
  minFillThreshold: 0.42,
  ambiguityDelta: 0.14,
  fiducialInset: 0.045,
};

export interface BubbleGeometry {
  questionNumber: number;
  option: string;
  cx: number;
  cy: number;
  radius: number;
}

export interface RollBubbleGeometry {
  colIndex: number;
  digit: number;
  cx: number;
  cy: number;
  radius: number;
}

export function getCanonicalFiducials(layout: OmrLayoutConfig): CornerPoints {
  const insetX = Math.round(CANONICAL_WIDTH * layout.fiducialInset);
  const insetY = Math.round(CANONICAL_HEIGHT * (layout.fiducialInset * 0.72));
  return {
    topLeft: { x: insetX, y: insetY },
    topRight: { x: CANONICAL_WIDTH - insetX, y: insetY },
    bottomLeft: { x: insetX, y: CANONICAL_HEIGHT - insetY },
    bottomRight: { x: CANONICAL_WIDTH - insetX, y: CANONICAL_HEIGHT - insetY },
  };
}

export function getRollNumberBubbleGrid(): RollBubbleGeometry[] {
  const items: RollBubbleGeometry[] = [];
  const startX = 640;
  const colSpacing = 44;
  const startY = 128;
  const rowSpacing = 17;
  const radius = 6.5;

  for (let col = 0; col < 6; col++) {
    for (let digit = 0; digit <= 9; digit++) {
      items.push({
        colIndex: col,
        digit,
        cx: startX + col * colSpacing,
        cy: startY + digit * rowSpacing,
        radius,
      });
    }
  }
  return items;
}

export function getQuestionBubbleGrid(
  totalQuestions: number,
  layout: OmrLayoutConfig
): BubbleGeometry[] {
  const bubbles: BubbleGeometry[] = [];
  const cols = Math.max(1, Math.min(4, Math.ceil(totalQuestions / Math.max(1, layout.questionsPerColumn))));
  const perCol = Math.ceil(totalQuestions / cols);
  const options = layout.options;

  const gridLeft = 80;
  const gridRight = CANONICAL_WIDTH - 75;
  const gridWidth = gridRight - gridLeft;
  const colWidth = gridWidth / cols;

  const gridTop = Math.round(CANONICAL_HEIGHT * layout.headerFraction) + 48;
  const gridBottom = CANONICAL_HEIGHT - 88;
  const usableHeight = gridBottom - gridTop;
  const rowStep = Math.min(36, usableHeight / Math.max(1, perCol));
  const radius = Math.max(7, Math.min(11.5, rowStep * 0.31));

  for (let q = 1; q <= totalQuestions; q++) {
    const colIdx = Math.floor((q - 1) / perCol);
    const rowIdx = (q - 1) % perCol;
    const baseX = gridLeft + colIdx * colWidth;
    const cy = gridTop + rowIdx * rowStep;
    const optStartX = baseX + 52;
    const optStep = Math.min(34, (colWidth - 68) / Math.max(1, options.length));

    for (let o = 0; o < options.length; o++) {
      bubbles.push({
        questionNumber: q,
        option: options[o],
        cx: optStartX + o * optStep,
        cy,
        radius,
      });
    }
  }

  return bubbles;
}

export function rgbaToGrayscale(rgba: Uint8ClampedArray | Uint8Array, width: number, height: number): Uint8Array {
  const gray = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    gray[i] = Math.round(0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2]);
  }
  return gray;
}

export function computeOtsuThreshold(gray: Uint8Array): number {
  const hist = new Uint32Array(256);
  for (let i = 0; i < gray.length; i++) {
    hist[gray[i]]++;
  }
  const total = gray.length;
  let sum = 0;
  for (let t = 0; t < 256; t++) {
    sum += t * hist[t];
  }

  let sumB = 0;
  let wB = 0;
  let maxVariance = -1;
  let threshold = 140;

  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;

    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const diff = mB - mF;
    const between = wB * wF * diff * diff;
    if (between > maxVariance) {
      maxVariance = between;
      threshold = t;
    }
  }
  return Math.max(70, Math.min(205, threshold));
}

function findFiducialInRegion(
  gray: Uint8Array,
  width: number,
  height: number,
  rx0: number,
  ry0: number,
  rx1: number,
  ry1: number,
  threshold: number
): Point2D | null {
  const minX = Math.max(0, Math.floor(rx0));
  const minY = Math.max(0, Math.floor(ry0));
  const maxX = Math.min(width - 1, Math.ceil(rx1));
  const maxY = Math.min(height - 1, Math.ceil(ry1));

  const regW = maxX - minX + 1;
  const regH = maxY - minY + 1;
  if (regW < 10 || regH < 10) return null;

  // Integral image over binary dark pixels inside corner quadrant
  const integral = new Uint32Array((regW + 1) * (regH + 1));
  const stride = regW + 1;
  const darkCutoff = Math.min(165, Math.round(threshold * 0.85));

  for (let y = 0; y < regH; y++) {
    let rowSum = 0;
    const gy = minY + y;
    for (let x = 0; x < regW; x++) {
      const gx = minX + x;
      const isDark = gray[gy * width + gx] < darkCutoff ? 1 : 0;
      rowSum += isDark;
      integral[(y + 1) * stride + (x + 1)] = integral[y * stride + (x + 1)] + rowSum;
    }
  }

  const boxSize = Math.max(8, Math.round(Math.min(width, height) * 0.022));
  const area = boxSize * boxSize;
  let bestDensity = 0;
  let bestCx = 0;
  let bestCy = 0;

  for (let y = 0; y <= regH - boxSize; y += 2) {
    for (let x = 0; x <= regW - boxSize; x += 2) {
      const count =
        integral[(y + boxSize) * stride + (x + boxSize)] -
        integral[y * stride + (x + boxSize)] -
        integral[(y + boxSize) * stride + x] +
        integral[y * stride + x];
      const density = count / area;
      if (density > bestDensity) {
        bestDensity = density;
        bestCx = minX + x + boxSize / 2;
        bestCy = minY + y + boxSize / 2;
      }
    }
  }

  if (bestDensity < 0.62) {
    return null;
  }

  // Refine centroid around peak
  const pad = Math.round(boxSize * 0.8);
  let sumX = 0;
  let sumY = 0;
  let sumW = 0;
  for (let y = Math.max(minY, Math.round(bestCy - pad)); y <= Math.min(maxY, Math.round(bestCy + pad)); y++) {
    for (let x = Math.max(minX, Math.round(bestCx - pad)); x <= Math.min(maxX, Math.round(bestCx + pad)); x++) {
      if (gray[y * width + x] < darkCutoff) {
        sumX += x;
        sumY += y;
        sumW++;
      }
    }
  }

  if (sumW < area * 0.35) return null;
  return { x: sumX / sumW, y: sumY / sumW };
}

export function detectCornerFiducials(
  gray: Uint8Array,
  width: number,
  height: number,
  threshold: number
): CornerPoints | null {
  const qw = width * 0.22;
  const qh = height * 0.22;

  const topLeft = findFiducialInRegion(gray, width, height, 0, 0, qw, qh, threshold);
  const topRight = findFiducialInRegion(gray, width, height, width - qw, 0, width - 1, qh, threshold);
  const bottomLeft = findFiducialInRegion(gray, width, height, 0, height - qh, qw, height - 1, threshold);
  const bottomRight = findFiducialInRegion(gray, width, height, width - qw, height - qh, width - 1, height - 1, threshold);

  if (!topLeft || !topRight || !bottomLeft || !bottomRight) {
    return null;
  }

  return { topLeft, topRight, bottomLeft, bottomRight };
}

function solveLinearSystem8(A: number[][], b: number[]): number[] | null {
  const n = 8;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(M[row][col]) > Math.abs(M[pivot][col])) {
        pivot = row;
      }
    }
    if (Math.abs(M[pivot][col]) < 1e-10) {
      return null;
    }
    [M[col], M[pivot]] = [M[pivot], M[col]];

    const div = M[col][col];
    for (let j = col; j <= n; j++) {
      M[col][j] /= div;
    }

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = M[row][col];
      for (let j = col; j <= n; j++) {
        M[row][j] -= factor * M[col][j];
      }
    }
  }

  return M.map((row) => row[n]);
}

export function computeHomography(src: Point2D[], dst: Point2D[]): number[] | null {
  if (src.length !== 4 || dst.length !== 4) return null;
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const sx = src[i].x;
    const sy = src[i].y;
    const dx = dst[i].x;
    const dy = dst[i].y;

    A.push([sx, sy, 1, 0, 0, 0, -dx * sx, -dx * sy]);
    b.push(dx);
    A.push([0, 0, 0, sx, sy, 1, -dy * sx, -dy * sy]);
    b.push(dy);
  }

  const h = solveLinearSystem8(A, b);
  if (!h) return null;
  return [...h, 1];
}

export function warpPerspectiveGray(
  srcGray: Uint8Array,
  srcW: number,
  srcH: number,
  dstToSrcMatrix: number[],
  dstW: number,
  dstH: number
): Uint8Array {
  const dst = new Uint8Array(dstW * dstH);
  const [h0, h1, h2, h3, h4, h5, h6, h7, h8] = dstToSrcMatrix;

  for (let y = 0; y < dstH; y++) {
    for (let x = 0; x < dstW; x++) {
      const denom = h6 * x + h7 * y + h8;
      if (Math.abs(denom) < 1e-7) {
        dst[y * dstW + x] = 255;
        continue;
      }
      const sx = (h0 * x + h1 * y + h2) / denom;
      const sy = (h3 * x + h4 * y + h5) / denom;

      if (sx < 0 || sy < 0 || sx >= srcW - 1 || sy >= srcH - 1) {
        dst[y * dstW + x] = 255;
        continue;
      }

      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const fx = sx - x0;
      const fy = sy - y0;

      const p00 = srcGray[y0 * srcW + x0];
      const p10 = srcGray[y0 * srcW + x0 + 1];
      const p01 = srcGray[(y0 + 1) * srcW + x0];
      const p11 = srcGray[(y0 + 1) * srcW + x0 + 1];

      const top = p00 + fx * (p10 - p00);
      const bot = p01 + fx * (p11 - p01);
      dst[y * dstW + x] = Math.round(top + fy * (bot - top));
    }
  }

  return dst;
}

function resizeGrayFallback(srcGray: Uint8Array, srcW: number, srcH: number, dstW: number, dstH: number): Uint8Array {
  const dst = new Uint8Array(dstW * dstH);
  for (let y = 0; y < dstH; y++) {
    const sy = (y / dstH) * (srcH - 1);
    const y0 = Math.floor(sy);
    const fy = sy - y0;
    const y1 = Math.min(srcH - 1, y0 + 1);
    for (let x = 0; x < dstW; x++) {
      const sx = (x / dstW) * (srcW - 1);
      const x0 = Math.floor(sx);
      const fx = sx - x0;
      const x1 = Math.min(srcW - 1, x0 + 1);
      const p00 = srcGray[y0 * srcW + x0];
      const p10 = srcGray[y0 * srcW + x1];
      const p01 = srcGray[y1 * srcW + x0];
      const p11 = srcGray[y1 * srcW + x1];
      const top = p00 + fx * (p10 - p00);
      const bot = p01 + fx * (p11 - p01);
      dst[y * dstW + x] = Math.round(top + fy * (bot - top));
    }
  }
  return dst;
}

function measureCircleFillRatio(
  gray: Uint8Array,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
  threshold: number
): number {
  const innerR = radius * 0.72;
  const r2 = innerR * innerR;
  const xStart = Math.max(0, Math.floor(cx - innerR));
  const xEnd = Math.min(width - 1, Math.ceil(cx + innerR));
  const yStart = Math.max(0, Math.floor(cy - innerR));
  const yEnd = Math.min(height - 1, Math.ceil(cy + innerR));

  let darkPixels = 0;
  let totalPixels = 0;

  for (let y = yStart; y <= yEnd; y++) {
    const dy = y - cy;
    for (let x = xStart; x <= xEnd; x++) {
      const dx = x - cx;
      if (dx * dx + dy * dy <= r2) {
        totalPixels++;
        if (gray[y * width + x] < threshold) {
          darkPixels++;
        }
      }
    }
  }

  if (totalPixels === 0) return 0;
  return Math.round((darkPixels / totalPixels) * 1000) / 1000;
}

export function processOmrPixels(
  rgbaPixels: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  totalQuestions: number,
  layout: OmrLayoutConfig = DEFAULT_TEMPLATE_LAYOUT
): OmrScanOutput {
  const rawGray = rgbaToGrayscale(rgbaPixels, width, height);
  const rawThreshold = computeOtsuThreshold(rawGray);
  const detectedCorners = detectCornerFiducials(rawGray, width, height, rawThreshold);

  let warpedGray: Uint8Array;
  let alignmentMode: OmrScanOutput['alignmentMode'] = 'normalized-fallback';

  if (detectedCorners) {
    const canonicalFiducials = getCanonicalFiducials(layout);
    const dstPts = [
      canonicalFiducials.topLeft,
      canonicalFiducials.topRight,
      canonicalFiducials.bottomLeft,
      canonicalFiducials.bottomRight,
    ];
    const srcPts = [
      detectedCorners.topLeft,
      detectedCorners.topRight,
      detectedCorners.bottomLeft,
      detectedCorners.bottomRight,
    ];
    const H = computeHomography(dstPts, srcPts);
    if (H) {
      warpedGray = warpPerspectiveGray(rawGray, width, height, H, CANONICAL_WIDTH, CANONICAL_HEIGHT);
      alignmentMode = 'perspective-fiducial';
    } else {
      warpedGray = resizeGrayFallback(rawGray, width, height, CANONICAL_WIDTH, CANONICAL_HEIGHT);
    }
  } else {
    warpedGray = resizeGrayFallback(rawGray, width, height, CANONICAL_WIDTH, CANONICAL_HEIGHT);
  }

  const warpedThreshold = computeOtsuThreshold(warpedGray);

  // Extract 6-digit Roll Number from Roll Number Bubble Grid
  const rollGrid = getRollNumberBubbleGrid();
  let scannedRollNumber = '';
  for (let col = 0; col < 6; col++) {
    let bestDigit = -1;
    let bestScore = 0;
    for (let digit = 0; digit <= 9; digit++) {
      const bubble = rollGrid.find((b) => b.colIndex === col && b.digit === digit);
      if (!bubble) continue;
      const score = measureCircleFillRatio(
        warpedGray,
        CANONICAL_WIDTH,
        CANONICAL_HEIGHT,
        bubble.cx,
        bubble.cy,
        bubble.radius,
        warpedThreshold
      );
      if (score > bestScore) {
        bestScore = score;
        bestDigit = digit;
      }
    }
    scannedRollNumber += bestScore >= layout.minFillThreshold * 0.8 && bestDigit >= 0 ? String(bestDigit) : '0';
  }

  // Extract question bubble scores
  const bubbleGrid = getQuestionBubbleGrid(totalQuestions, layout);
  const byQuestion = new Map<number, Record<string, number>>();
  for (const b of bubbleGrid) {
    const score = measureCircleFillRatio(
      warpedGray,
      CANONICAL_WIDTH,
      CANONICAL_HEIGHT,
      b.cx,
      b.cy,
      b.radius,
      warpedThreshold
    );
    const existing = byQuestion.get(b.questionNumber) ?? {};
    existing[b.option] = score;
    byQuestion.set(b.questionNumber, existing);
  }

  const recognizedAnswers: RecognizedAnswerDto[] = [];
  let confidenceSum = 0;
  let needsReviewCount = 0;

  for (let q = 1; q <= totalQuestions; q++) {
    const fillScores = byQuestion.get(q) ?? {};
    const sorted = Object.entries(fillScores).sort((a, b) => b[1] - a[1]);
    const [topOpt, topScore] = sorted[0] ?? ['A', 0];
    const secondScore = sorted[1]?.[1] ?? 0;

    const filledAboveMin = sorted.filter(([, s]) => s >= layout.minFillThreshold).map(([opt]) => opt);

    let classification: BubbleClassification = 'blank';
    let detectedOptions: string[] = [];
    let confidence = 0.96;

    if (filledAboveMin.length > 1) {
      classification = 'multiple';
      detectedOptions = filledAboveMin;
      confidence = 0.72;
      needsReviewCount++;
    } else if (filledAboveMin.length === 1) {
      if (topScore - secondScore < layout.ambiguityDelta) {
        classification = 'uncertain';
        detectedOptions = [topOpt];
        confidence = Math.max(0.45, Math.min(0.75, 0.5 + (topScore - secondScore) * 1.6));
        needsReviewCount++;
      } else {
        classification = 'filled';
        detectedOptions = [topOpt];
        confidence = Math.min(0.99, 0.78 + (topScore - secondScore) * 0.25);
      }
    } else if (topScore >= layout.minFillThreshold * 0.58) {
      classification = 'uncertain';
      detectedOptions = [topOpt];
      confidence = 0.55;
      needsReviewCount++;
    } else {
      classification = 'blank';
      detectedOptions = [];
      confidence = Math.min(0.98, 0.96 - topScore * 0.4);
    }

    if (alignmentMode === 'normalized-fallback') {
      confidence = Math.max(0.35, confidence - 0.12);
    }

    const roundedConf = Math.round(confidence * 100) / 100;
    confidenceSum += roundedConf;

    recognizedAnswers.push({
      questionNumber: q,
      detectedOptions,
      fillScores,
      confidence: roundedConf,
      classification,
      manualOverrideOption: null,
      isOverridden: false,
    });
  }

  const overallConfidence =
    totalQuestions > 0 ? Math.round((confidenceSum / totalQuestions) * 100) / 100 : 1;

  return {
    canonicalWidth: CANONICAL_WIDTH,
    canonicalHeight: CANONICAL_HEIGHT,
    boundaryDetected: Boolean(detectedCorners),
    alignmentMode,
    detectedCorners,
    otsuThreshold: warpedThreshold,
    overallConfidence,
    needsReviewCount,
    scannedRollNumber,
    recognizedAnswers,
    warpedGrayPixels: warpedGray,
  };
}
