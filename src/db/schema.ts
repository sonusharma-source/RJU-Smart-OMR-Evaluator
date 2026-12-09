import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export interface OmrLayoutConfig {
  aspectRatio: number; // width / height
  headerFraction: number;
  columns: number;
  questionsPerColumn: number;
  options: string[];
  minFillThreshold: number;
  ambiguityDelta: number;
  fiducialInset: number;
}

export const faculties = pgTable('faculties', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const programs = pgTable('programs', {
  id: serial('id').primaryKey(),
  facultyId: integer('faculty_id')
    .references(() => faculties.id, { onDelete: 'cascade' })
    .notNull(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  totalSemesters: integer('total_semesters').default(8).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const students = pgTable('students', {
  id: serial('id').primaryKey(),
  rollNumber: text('roll_number').notNull().unique(),
  registrationNumber: text('registration_number').notNull().unique(),
  fullName: text('full_name').notNull(),
  email: text('email'),
  facultyId: integer('faculty_id')
    .references(() => faculties.id)
    .notNull(),
  programId: integer('program_id')
    .references(() => programs.id)
    .notNull(),
  semester: integer('semester').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  fullName: text('full_name').notNull(),
  role: text('role').default('examiner').notNull(), // super_admin | exam_admin | examiner | student
  studentId: integer('student_id').references(() => students.id, { onDelete: 'set null' }),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const omrTemplates = pgTable('omr_templates', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  totalQuestions: integer('total_questions').notNull(),
  optionsCount: integer('options_count').default(4).notNull(),
  columnsCount: integer('columns_count').default(4).notNull(),
  layoutConfig: jsonb('layout_config').$type<OmrLayoutConfig>().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const examinations = pgTable('examinations', {
  id: serial('id').primaryKey(),
  examCode: text('exam_code').notNull().unique(),
  title: text('title').notNull(),
  academicYear: text('academic_year').notNull(),
  facultyId: integer('faculty_id')
    .references(() => faculties.id)
    .notNull(),
  programId: integer('program_id')
    .references(() => programs.id)
    .notNull(),
  semester: integer('semester').notNull(),
  examDate: text('exam_date').notNull(), // YYYY-MM-DD
  templateId: integer('template_id')
    .references(() => omrTemplates.id)
    .notNull(),
  totalQuestions: integer('total_questions').notNull(),
  optionsCount: integer('options_count').default(4).notNull(),
  marksPerCorrect: real('marks_per_correct').default(1).notNull(),
  negativeMarksPerWrong: real('negative_marks_per_wrong').default(0.25).notNull(),
  unansweredMarks: real('unanswered_marks').default(0).notNull(),
  multipleMarkPolicy: text('multiple_mark_policy').default('treat_as_wrong').notNull(), // treat_as_wrong | zero_marks | flag_for_review
  passPercentage: real('pass_percentage').default(40).notNull(),
  status: text('status').default('active').notNull(), // draft | active | completed
  createdBy: integer('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const answerKeys = pgTable(
  'answer_keys',
  {
    id: serial('id').primaryKey(),
    examinationId: integer('examination_id')
      .references(() => examinations.id, { onDelete: 'cascade' })
      .notNull(),
    questionNumber: integer('question_number').notNull(),
    correctOption: text('correct_option').notNull(), // A | B | C | D | E
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('answer_keys_exam_question_idx').on(table.examinationId, table.questionNumber),
  ]
);

export const omrSubmissions = pgTable('omr_submissions', {
  id: serial('id').primaryKey(),
  examinationId: integer('examination_id')
    .references(() => examinations.id, { onDelete: 'cascade' })
    .notNull(),
  studentId: integer('student_id').references(() => students.id, { onDelete: 'set null' }),
  scannedRollNumber: text('scanned_roll_number').notNull(),
  scannedRegNumber: text('scanned_reg_number').default('').notNull(),
  scannedStudentName: text('scanned_student_name').default('').notNull(),
  originalFilename: text('original_filename').notNull(),
  fileFormat: text('file_format').notNull(),
  imageDataUrl: text('image_data_url').notNull(),
  alignedPreviewUrl: text('aligned_preview_url'),
  overallConfidence: real('overall_confidence').default(0).notNull(),
  status: text('status').default('needs_review').notNull(), // processing | needs_review | verified | evaluated | rejected
  uploadedBy: integer('uploaded_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const recognizedAnswers = pgTable(
  'recognized_answers',
  {
    id: serial('id').primaryKey(),
    submissionId: integer('submission_id')
      .references(() => omrSubmissions.id, { onDelete: 'cascade' })
      .notNull(),
    questionNumber: integer('question_number').notNull(),
    detectedOptions: jsonb('detected_options').$type<string[]>().notNull(),
    fillScores: jsonb('fill_scores').$type<Record<string, number>>().notNull(),
    confidence: real('confidence').notNull(),
    classification: text('classification').notNull(), // filled | blank | multiple | uncertain
    manualOverrideOption: text('manual_override_option'),
    isOverridden: boolean('is_overridden').default(false).notNull(),
  },
  (table) => [
    uniqueIndex('recognized_answers_sub_q_idx').on(table.submissionId, table.questionNumber),
  ]
);

export const evaluationResults = pgTable(
  'evaluation_results',
  {
    id: serial('id').primaryKey(),
    submissionId: integer('submission_id')
      .references(() => omrSubmissions.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    examinationId: integer('examination_id')
      .references(() => examinations.id, { onDelete: 'cascade' })
      .notNull(),
    studentId: integer('student_id')
      .references(() => students.id, { onDelete: 'cascade' })
      .notNull(),
    totalQuestions: integer('total_questions').notNull(),
    correctCount: integer('correct_count').notNull(),
    wrongCount: integer('wrong_count').notNull(),
    unansweredCount: integer('unanswered_count').notNull(),
    multipleMarkedCount: integer('multiple_marked_count').notNull(),
    marksBeforeNegative: real('marks_before_negative').notNull(),
    negativeMarks: real('negative_marks').notNull(),
    finalMarks: real('final_marks').notNull(),
    maxMarks: real('max_marks').notNull(),
    percentage: real('percentage').notNull(),
    resultStatus: text('result_status').notNull(), // PASS | FAIL
    finalizedBy: integer('finalized_by').references(() => users.id, { onDelete: 'set null' }),
    finalizedAt: timestamp('finalized_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('evaluation_results_exam_student_idx').on(table.examinationId, table.studentId),
  ]
);

export const generatedMarksheets = pgTable('generated_marksheets', {
  id: serial('id').primaryKey(),
  evaluationId: integer('evaluation_id')
    .references(() => evaluationResults.id, { onDelete: 'cascade' })
    .notNull(),
  marksheetNumber: text('marksheet_number').notNull().unique(),
  version: integer('version').default(1).notNull(),
  generatedBy: integer('generated_by').references(() => users.id, { onDelete: 'set null' }),
  generatedAt: timestamp('generated_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorUserId: integer('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
  actorEmail: text('actor_email').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull(),
  previousValue: jsonb('previous_value').$type<Record<string, unknown> | null>(),
  newValue: jsonb('new_value').$type<Record<string, unknown> | null>(),
  reason: text('reason').default('').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Relations
export const facultiesRelations = relations(faculties, ({ many }) => ({
  programs: many(programs),
  students: many(students),
  examinations: many(examinations),
}));

export const programsRelations = relations(programs, ({ one, many }) => ({
  faculty: one(faculties, {
    fields: [programs.facultyId],
    references: [faculties.id],
  }),
  students: many(students),
  examinations: many(examinations),
}));

export const studentsRelations = relations(students, ({ one, many }) => ({
  faculty: one(faculties, {
    fields: [students.facultyId],
    references: [faculties.id],
  }),
  program: one(programs, {
    fields: [students.programId],
    references: [programs.id],
  }),
  evaluations: many(evaluationResults),
}));

export const examinationsRelations = relations(examinations, ({ one, many }) => ({
  faculty: one(faculties, {
    fields: [examinations.facultyId],
    references: [faculties.id],
  }),
  program: one(programs, {
    fields: [examinations.programId],
    references: [programs.id],
  }),
  template: one(omrTemplates, {
    fields: [examinations.templateId],
    references: [omrTemplates.id],
  }),
  answerKeys: many(answerKeys),
  submissions: many(omrSubmissions),
  evaluations: many(evaluationResults),
}));

export const omrSubmissionsRelations = relations(omrSubmissions, ({ one, many }) => ({
  examination: one(examinations, {
    fields: [omrSubmissions.examinationId],
    references: [examinations.id],
  }),
  student: one(students, {
    fields: [omrSubmissions.studentId],
    references: [students.id],
  }),
  recognizedAnswers: many(recognizedAnswers),
  evaluationResult: one(evaluationResults),
}));
