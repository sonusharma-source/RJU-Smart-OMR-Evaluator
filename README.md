# RJU Smart OMR Evaluation System

Automated Optical Mark Recognition (OMR) scanning, configurable answer key evaluation, analytics dashboard, and official A4 PDF marksheet generation system built for RJU University.

## Architecture Overview

- **Frontend (`src/`)**: React 19, TypeScript, Tailwind CSS v4 (Light & Dark themes), Recharts analytics, `pdfjs-dist` PDF sheet rasterization.
- **Backend (`server.ts`)**: Express REST API with Firebase ID Token verification, 4-role RBAC (`super_admin`, `exam_admin`, `examiner`, `student`), `jimp` image decoding, and immutable audit logging.
- **Database (`src/db/`)**: Cloud SQL PostgreSQL managed via Drizzle ORM (`faculties`, `programs`, `students`, `users`, `omr_templates`, `examinations`, `answer_keys`, `omr_submissions`, `recognized_answers`, `evaluation_results`, `generated_marksheets`, `audit_logs`).
- **OMR Vision Engine (`src/engine/omrVision.ts`)**: Grayscale conversion, Otsu thresholding, corner fiducial detection, 8-DOF 2D perspective homography warping, roll-number bubble matrix extraction, circular ROI fill-ratio analysis, and confidence scoring.
- **Evaluation & PDF Engines (`src/engine/evaluator.ts`, `src/engine/pdfMarksheet.ts`)**: Deterministic configurable positive/negative/multiple-mark grading, A4 PDF generation (`pdf-lib`), batch ZIP archives (`jszip`), and sanitized CSV / OOXML Excel (`.xlsx`) exports.

## Development & Testing

- Run unit tests: `npx --yes tsx --test src/engine/omrEngine.test.ts`
- Type check: `npm run lint`
- Build production bundle: `npm run build`
- Start dev server: `npm run dev`
