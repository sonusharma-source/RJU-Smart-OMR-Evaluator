import JSZip from 'jszip';
import { PDFDocument, StandardFonts, rgb, type PDFImage, type PDFPage } from 'pdf-lib';
import type { EvaluationResultDto } from '../types/omr.ts';

const NAVY = rgb(0.06, 0.14, 0.30);
const GOLD = rgb(0.71, 0.55, 0.18);
const SLATE_900 = rgb(0.08, 0.11, 0.16);
const SLATE_600 = rgb(0.35, 0.41, 0.49);
const SLATE_200 = rgb(0.85, 0.88, 0.92);
const BG_SOFT = rgb(0.96, 0.97, 0.98);
const GREEN = rgb(0.08, 0.50, 0.24);
const GREEN_BG = rgb(0.92, 0.98, 0.94);
const RED = rgb(0.75, 0.14, 0.14);
const RED_BG = rgb(0.99, 0.93, 0.93);
const AMBER = rgb(0.72, 0.42, 0.05);
const AMBER_BG = rgb(0.99, 0.96, 0.89);

function drawRoundedBorderRect(
  page: PDFPage,
  x: number,
  y: number,
  w: number,
  h: number,
  fill?: ReturnType<typeof rgb>,
  border?: ReturnType<typeof rgb>
) {
  page.drawRectangle({
    x,
    y,
    width: w,
    height: h,
    color: fill,
    borderColor: border,
    borderWidth: border ? 0.8 : 0,
  });
}

export async function generateMarksheetPdf(
  result: EvaluationResultDto,
  sealImageBytes?: Uint8Array | null
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`RJU Marksheet - ${result.rollNumber} - ${result.examCode}`);
  pdfDoc.setAuthor('RJU University Examination Controller');
  pdfDoc.setSubject(`Official OMR Evaluation Marksheet for ${result.studentName}`);

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await pdfDoc.embedFont(StandardFonts.CourierBold);

  let sealImg: PDFImage | null = null;
  if (sealImageBytes && sealImageBytes.length > 0) {
    try {
      sealImg = await pdfDoc.embedJpg(sealImageBytes);
    } catch {
      try {
        sealImg = await pdfDoc.embedPng(sealImageBytes);
      } catch {
        sealImg = null;
      }
    }
  }

  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  let page = pdfDoc.addPage([pageWidth, pageHeight]);

  // Outer institutional frame
  page.drawRectangle({
    x: 24,
    y: 24,
    width: pageWidth - 48,
    height: pageHeight - 48,
    borderColor: NAVY,
    borderWidth: 1.6,
  });
  page.drawRectangle({
    x: 28,
    y: 28,
    width: pageWidth - 56,
    height: pageHeight - 56,
    borderColor: GOLD,
    borderWidth: 0.6,
  });

  // University Header Band
  const headerTop = pageHeight - 42;
  if (sealImg) {
    page.drawImage(sealImg, { x: 44, y: headerTop - 64, width: 60, height: 60 });
  } else {
    page.drawCircle({ x: 74, y: headerTop - 34, size: 26, borderColor: NAVY, borderWidth: 1.5 });
    page.drawText('RJU', { x: 59, y: headerTop - 39, size: 14, font: fontBold, color: NAVY });
  }

  page.drawText('RJU UNIVERSITY', {
    x: 118,
    y: headerTop - 22,
    size: 20,
    font: fontBold,
    color: NAVY,
  });
  page.drawText('OFFICE OF THE CONTROLLER OF EXAMINATIONS · OFFICIAL OMR MARKSHEET', {
    x: 118,
    y: headerTop - 38,
    size: 8.5,
    font: fontBold,
    color: GOLD,
  });
  page.drawText(`${result.examTitle} (${result.examCode})`, {
    x: 118,
    y: headerTop - 54,
    size: 11.5,
    font: fontBold,
    color: SLATE_900,
  });
  page.drawText(
    `Academic Year: ${result.academicYear}  |  Faculty: ${result.facultyName}  |  Semester ${result.semester}`,
    {
      x: 118,
      y: headerTop - 68,
      size: 8.8,
      font: fontRegular,
      color: SLATE_600,
    }
  );

  // Header divider
  page.drawLine({
    start: { x: 40, y: headerTop - 80 },
    end: { x: pageWidth - 40, y: headerTop - 80 },
    thickness: 1.2,
    color: NAVY,
  });

  // Marksheet Ref & Status
  const metaY = headerTop - 98;
  page.drawText(`Marksheet No: ${result.marksheetNumber || `RJU-${result.examCode}-${result.rollNumber}`}`, {
    x: 42,
    y: metaY,
    size: 8.5,
    font: fontMono,
    color: SLATE_600,
  });
  page.drawText(`Exam Date: ${result.examDate}`, {
    x: 445,
    y: metaY,
    size: 8.5,
    font: fontRegular,
    color: SLATE_600,
  });

  // Student Information Box
  const infoBoxTop = metaY - 12;
  const infoBoxH = 68;
  drawRoundedBorderRect(page, 40, infoBoxTop - infoBoxH, pageWidth - 80, infoBoxH, BG_SOFT, SLATE_200);

  page.drawText('CANDIDATE DETAILS', {
    x: 52,
    y: infoBoxTop - 16,
    size: 8,
    font: fontBold,
    color: NAVY,
  });

  page.drawText('Student Name:', { x: 52, y: infoBoxTop - 34, size: 9.5, font: fontRegular, color: SLATE_600 });
  page.drawText(result.studentName, { x: 138, y: infoBoxTop - 34, size: 10, font: fontBold, color: SLATE_900 });

  page.drawText('Program:', { x: 52, y: infoBoxTop - 52, size: 9.5, font: fontRegular, color: SLATE_600 });
  page.drawText(result.programName, { x: 138, y: infoBoxTop - 52, size: 9.5, font: fontBold, color: SLATE_900 });

  page.drawText('Roll Number:', { x: 335, y: infoBoxTop - 34, size: 9.5, font: fontRegular, color: SLATE_600 });
  page.drawText(result.rollNumber, { x: 428, y: infoBoxTop - 34, size: 10, font: fontMono, color: NAVY });

  page.drawText('Reg. Number:', { x: 335, y: infoBoxTop - 52, size: 9.5, font: fontRegular, color: SLATE_600 });
  page.drawText(result.registrationNumber, { x: 428, y: infoBoxTop - 52, size: 9.5, font: fontMono, color: SLATE_900 });

  // Performance Summary Table
  const tableTop = infoBoxTop - infoBoxH - 18;
  page.drawText('EXAMINATION PERFORMANCE SUMMARY', {
    x: 42,
    y: tableTop,
    size: 9,
    font: fontBold,
    color: NAVY,
  });

  const rows: Array<[string, string, boolean?]> = [
    ['Total Questions', String(result.totalQuestions)],
    ['Correct Answers', String(result.correctCount)],
    ['Wrong Answers', String(result.wrongCount)],
    ['Unanswered (Blank)', String(result.unansweredCount)],
    ['Multiple-Marked Responses', String(result.multipleMarkedCount)],
    ['Marks Before Negative Marking', result.marksBeforeNegative.toFixed(2)],
    ['Negative Marks Deducted', result.negativeMarks.toFixed(2)],
    ['Final Marks Obtained', result.finalMarks.toFixed(2), true],
    ['Full Marks (Maximum)', result.maxMarks.toFixed(2)],
    ['Overall Percentage', `${result.percentage.toFixed(2)}%`, true],
    ['Result Status', result.resultStatus, true],
  ];

  let curY = tableTop - 10;
  const rowH = 19;
  const tableW = pageWidth - 80;

  // Table header
  drawRoundedBorderRect(page, 40, curY - rowH, tableW, rowH, NAVY, NAVY);
  page.drawText('Description', { x: 52, y: curY - 13, size: 9, font: fontBold, color: rgb(1, 1, 1) });
  page.drawText('Result', { x: 455, y: curY - 13, size: 9, font: fontBold, color: rgb(1, 1, 1) });
  curY -= rowH;

  rows.forEach(([label, val, highlight], idx) => {
    const fill = highlight
      ? label === 'Result Status'
        ? result.resultStatus === 'PASS'
          ? GREEN_BG
          : RED_BG
        : BG_SOFT
      : idx % 2 === 0
      ? rgb(1, 1, 1)
      : rgb(0.985, 0.988, 0.992);

    drawRoundedBorderRect(page, 40, curY - rowH, tableW, rowH, fill, SLATE_200);
    page.drawText(label, {
      x: 52,
      y: curY - 13,
      size: 9,
      font: highlight ? fontBold : fontRegular,
      color: SLATE_900,
    });

    const valColor =
      label === 'Result Status'
        ? result.resultStatus === 'PASS'
          ? GREEN
          : RED
        : highlight
        ? NAVY
        : SLATE_900;

    page.drawText(val, {
      x: 455,
      y: curY - 13,
      size: 9.5,
      font: highlight ? fontBold : fontMono,
      color: valColor,
    });
    curY -= rowH;
  });

  // Question-wise Evaluation Grid
  const breakdown = result.questionBreakdown ?? [];
  if (breakdown.length > 0) {
    curY -= 18;
    page.drawText('QUESTION-WISE EVALUATION RECORD', {
      x: 42,
      y: curY,
      size: 9,
      font: fontBold,
      color: NAVY,
    });
    curY -= 10;

    const cols = 4;
    const colW = (pageWidth - 80 - (cols - 1) * 6) / cols;
    const cellH = 14.5;
    const perCol = Math.ceil(breakdown.length / cols);

    // Column headers
    for (let c = 0; c < cols; c++) {
      const cx = 40 + c * (colW + 6);
      drawRoundedBorderRect(page, cx, curY - 15, colW, 15, BG_SOFT, SLATE_200);
      page.drawText('Q#   Sel   Key   Status', {
        x: cx + 6,
        y: curY - 11,
        size: 7.2,
        font: fontBold,
        color: NAVY,
      });
    }
    curY -= 15;

    const startGridY = curY;
    let maxRowY = curY;

    for (let i = 0; i < breakdown.length; i++) {
      const item = breakdown[i];
      const c = Math.floor(i / perCol);
      const r = i % perCol;
      const cx = 40 + c * (colW + 6);
      const cy = startGridY - r * cellH;

      // If overflow near bottom signature zone, break to page 2
      if (cy - cellH < 115) {
        page = pdfDoc.addPage([pageWidth, pageHeight]);
        page.drawRectangle({
          x: 24,
          y: 24,
          width: pageWidth - 48,
          height: pageHeight - 48,
          borderColor: NAVY,
          borderWidth: 1.6,
        });
        page.drawText(`RJU UNIVERSITY · QUESTION-WISE EVALUATION (CONT.) · ROLL NO: ${result.rollNumber}`, {
          x: 40,
          y: pageHeight - 48,
          size: 9,
          font: fontBold,
          color: NAVY,
        });
        const remaining = breakdown.slice(i);
        const remPerCol = Math.ceil(remaining.length / cols);
        let p2Start = pageHeight - 72;
        for (let cc = 0; cc < cols; cc++) {
          const pcx = 40 + cc * (colW + 6);
          drawRoundedBorderRect(page, pcx, p2Start - 15, colW, 15, BG_SOFT, SLATE_200);
          page.drawText('Q#   Sel   Key   Status', {
            x: pcx + 6,
            y: p2Start - 11,
            size: 7.2,
            font: fontBold,
            color: NAVY,
          });
        }
        p2Start -= 15;
        for (let k = 0; k < remaining.length; k++) {
          const it = remaining[k];
          const cc = Math.floor(k / remPerCol);
          const rr = k % remPerCol;
          const pcx = 40 + cc * (colW + 6);
          const pcy = p2Start - rr * cellH;
          const bg =
            it.outcome === 'correct'
              ? GREEN_BG
              : it.outcome === 'wrong'
              ? RED_BG
              : it.outcome === 'multiple_marked'
              ? AMBER_BG
              : rgb(1, 1, 1);
          const fg =
            it.outcome === 'correct'
              ? GREEN
              : it.outcome === 'wrong'
              ? RED
              : it.outcome === 'multiple_marked'
              ? AMBER
              : SLATE_600;
          const tag =
            it.outcome === 'correct'
              ? 'OK'
              : it.outcome === 'wrong'
              ? 'X'
              : it.outcome === 'multiple_marked'
              ? 'MUL'
              : '--';
          drawRoundedBorderRect(page, pcx, pcy - cellH, colW, cellH, bg, SLATE_200);
          const qStr = String(it.questionNumber).padStart(2, '0');
          const selStr = (it.selectedOption ?? '-').padEnd(5, ' ');
          const keyStr = (it.correctOption ?? '-').padEnd(4, ' ');
          page.drawText(`${qStr}   ${selStr} ${keyStr} ${tag}`, {
            x: pcx + 6,
            y: pcy - 10.5,
            size: 7.2,
            font: fontMono,
            color: fg,
          });
        }
        break;
      }

      const bg =
        item.outcome === 'correct'
          ? GREEN_BG
          : item.outcome === 'wrong'
          ? RED_BG
          : item.outcome === 'multiple_marked'
          ? AMBER_BG
          : rgb(1, 1, 1);
      const fg =
        item.outcome === 'correct'
          ? GREEN
          : item.outcome === 'wrong'
          ? RED
          : item.outcome === 'multiple_marked'
          ? AMBER
          : SLATE_600;
      const tag =
        item.outcome === 'correct'
          ? 'OK'
          : item.outcome === 'wrong'
          ? 'X'
          : item.outcome === 'multiple_marked'
          ? 'MUL'
          : '--';

      drawRoundedBorderRect(page, cx, cy - cellH, colW, cellH, bg, SLATE_200);
      const qStr = String(item.questionNumber).padStart(2, '0');
      const selStr = (item.selectedOption ?? '-').padEnd(5, ' ');
      const keyStr = (item.correctOption ?? '-').padEnd(4, ' ');
      page.drawText(`${qStr}   ${selStr} ${keyStr} ${tag}`, {
        x: cx + 6,
        y: cy - 10.5,
        size: 7.2,
        font: fontMono,
        color: fg,
      });

      if (cy - cellH < maxRowY) {
        maxRowY = cy - cellH;
      }
    }
  }

  // Controller Signature & Official Footer on the last page
  const lastPage = pdfDoc.getPages()[pdfDoc.getPageCount() - 1];
  lastPage.drawLine({
    start: { x: 40, y: 102 },
    end: { x: pageWidth - 40, y: 102 },
    thickness: 0.7,
    color: SLATE_200,
  });

  lastPage.drawText(`Evaluated on: ${new Date(result.finalizedAt).toISOString().slice(0, 10)}`, {
    x: 42,
    y: 74,
    size: 8.5,
    font: fontRegular,
    color: SLATE_600,
  });
  lastPage.drawText('Generated via RJU Smart OMR Evaluation System', {
    x: 42,
    y: 60,
    size: 8,
    font: fontRegular,
    color: SLATE_600,
  });

  lastPage.drawLine({
    start: { x: 380, y: 74 },
    end: { x: 545, y: 74 },
    thickness: 0.9,
    color: SLATE_900,
  });
  lastPage.drawText('Controller of Examinations', {
    x: 400,
    y: 60,
    size: 8.5,
    font: fontBold,
    color: NAVY,
  });
  lastPage.drawText('RJU University · Official Academic Record', {
    x: 40,
    y: 38,
    size: 7.5,
    font: fontRegular,
    color: SLATE_600,
  });

  return pdfDoc.save();
}

export async function generateMarksheetsZip(
  results: EvaluationResultDto[],
  sealImageBytes?: Uint8Array | null
): Promise<Uint8Array> {
  const zip = new JSZip();
  for (const res of results) {
    const pdfBytes = await generateMarksheetPdf(res, sealImageBytes);
    const safeRoll = res.rollNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeExam = res.examCode.replace(/[^a-zA-Z0-9_-]/g, '_');
    zip.file(`${safeExam}_${safeRoll}_Marksheet.pdf`, pdfBytes);
  }
  return zip.generateAsync({ type: 'uint8array' });
}
