import JSZip from 'jszip';
import type { EvaluationResultDto } from '../types/omr.ts';

function sanitizeSpreadsheetCell(value: string | number): string {
  const str = String(value);
  // Mitigate spreadsheet formula injection when opened in Excel
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  return safe;
}

function escapeCsvField(value: string | number): string {
  const safe = sanitizeSpreadsheetCell(value);
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildResultsCsv(results: EvaluationResultDto[]): string {
  const headers = [
    'Student Name',
    'Roll Number',
    'Registration Number',
    'Examination',
    'Academic Year',
    'Semester',
    'Faculty',
    'Program',
    'Total Questions',
    'Correct Answers',
    'Wrong Answers',
    'Blank Answers',
    'Multiple Marked',
    'Marks Before Negative',
    'Negative Marks',
    'Final Marks',
    'Full Marks',
    'Percentage',
    'Status',
  ];

  const rows = results.map((r) => [
    r.studentName,
    r.rollNumber,
    r.registrationNumber,
    r.examTitle,
    r.academicYear,
    r.semester,
    r.facultyName,
    r.programName,
    r.totalQuestions,
    r.correctCount,
    r.wrongCount,
    r.unansweredCount,
    r.multipleMarkedCount,
    r.marksBeforeNegative.toFixed(2),
    r.negativeMarks.toFixed(2),
    r.finalMarks.toFixed(2),
    r.maxMarks.toFixed(2),
    `${r.percentage.toFixed(2)}%`,
    r.resultStatus,
  ]);

  return [headers, ...rows].map((row) => row.map(escapeCsvField).join(',')).join('\r\n');
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLetter(index: number): string {
  let n = index;
  let result = '';
  while (n >= 0) {
    result = String.fromCharCode((n % 26) + 65) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

export async function buildResultsXlsxBuffer(results: EvaluationResultDto[]): Promise<Uint8Array> {
  const headers = [
    'Student Name',
    'Roll Number',
    'Registration Number',
    'Examination',
    'Semester',
    'Faculty',
    'Total Questions',
    'Correct Answers',
    'Wrong Answers',
    'Blank Answers',
    'Negative Marks',
    'Final Marks',
    'Full Marks',
    'Percentage',
    'Status',
  ];

  const sheetRows: Array<Array<string | number>> = [
    headers,
    ...results.map((r) => [
      r.studentName,
      r.rollNumber,
      r.registrationNumber,
      r.examTitle,
      r.semester,
      r.facultyName,
      r.totalQuestions,
      r.correctCount,
      r.wrongCount,
      r.unansweredCount,
      r.negativeMarks,
      r.finalMarks,
      r.maxMarks,
      r.percentage,
      r.resultStatus,
    ]),
  ];

  const rowsXml = sheetRows
    .map((row, rIdx) => {
      const cellsXml = row
        .map((cell, cIdx) => {
          const ref = `${colLetter(cIdx)}${rIdx + 1}`;
          if (typeof cell === 'number') {
            return `<c r="${ref}" t="n"><v>${cell}</v></c>`;
          }
          const safe = escapeXml(sanitizeSpreadsheetCell(cell));
          return `<c r="${ref}" t="inlineStr"><is><t>${safe}</t></is></c>`;
        })
        .join('');
      return `<row r="${rIdx + 1}">${cellsXml}</row>`;
    })
    .join('');

  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
  );
  zip.file(
    'xl/_rels/workbook.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>`
  );
  zip.file(
    'xl/workbook.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="RJU OMR Results" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`
  );
  zip.file(
    'xl/worksheets/sheet1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${rowsXml}</sheetData>
</worksheet>`
  );

  return zip.generateAsync({ type: 'uint8array' });
}
