import type {
  BubbleClassification,
  MultipleMarkPolicy,
  QuestionEvaluationDetail,
} from '../types/omr.ts';

export interface RecognizedQuestionInput {
  questionNumber: number;
  detectedOptions: string[];
  classification: BubbleClassification;
  confidence: number;
  manualOverrideOption?: string | null;
  isOverridden?: boolean;
}

export interface MarkingConfig {
  totalQuestions: number;
  marksPerCorrect: number;
  negativeMarksPerWrong: number;
  unansweredMarks: number;
  multipleMarkPolicy: MultipleMarkPolicy;
  passPercentage: number;
}

export interface EvaluationSummary {
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  multipleMarkedCount: number;
  marksBeforeNegative: number;
  negativeMarks: number;
  finalMarks: number;
  maxMarks: number;
  percentage: number;
  resultStatus: 'PASS' | 'FAIL';
  hasUnresolvedMultipleMarks: boolean;
  questionBreakdown: QuestionEvaluationDetail[];
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function evaluateAnswers(
  recognized: RecognizedQuestionInput[],
  answerKey: Record<number, string>,
  config: MarkingConfig
): EvaluationSummary {
  if (config.totalQuestions <= 0) {
    throw new Error('totalQuestions must be greater than 0');
  }
  if (config.marksPerCorrect <= 0) {
    throw new Error('marksPerCorrect must be greater than 0');
  }
  if (config.negativeMarksPerWrong < 0) {
    throw new Error('negativeMarksPerWrong cannot be negative');
  }

  const byQuestion = new Map<number, RecognizedQuestionInput>();
  for (const item of recognized) {
    byQuestion.set(item.questionNumber, item);
  }

  let correctCount = 0;
  let wrongCount = 0;
  let unansweredCount = 0;
  let multipleMarkedCount = 0;
  let marksBeforeNegative = 0;
  let negativeMarks = 0;
  let hasUnresolvedMultipleMarks = false;

  const questionBreakdown: QuestionEvaluationDetail[] = [];

  for (let q = 1; q <= config.totalQuestions; q++) {
    const rec = byQuestion.get(q);
    const officialCorrect = (answerKey[q] || '').trim().toUpperCase() || null;

    const override = rec?.isOverridden ? (rec.manualOverrideOption ?? '').trim().toUpperCase() : null;
    const isOverridden = Boolean(rec?.isOverridden);

    let effectiveOption: string | null = null;
    let effectiveClass: BubbleClassification = rec?.classification ?? 'blank';

    if (isOverridden) {
      if (!override || override === 'BLANK') {
        effectiveOption = null;
        effectiveClass = 'blank';
      } else if (override === 'MULTI') {
        effectiveOption = 'MULTI';
        effectiveClass = 'multiple';
      } else {
        effectiveOption = override;
        effectiveClass = 'filled';
      }
    } else if (rec) {
      if (rec.classification === 'multiple' || rec.detectedOptions.length > 1) {
        effectiveOption = 'MULTI';
        effectiveClass = 'multiple';
      } else if (rec.classification === 'filled' && rec.detectedOptions.length === 1) {
        effectiveOption = rec.detectedOptions[0].toUpperCase();
        effectiveClass = 'filled';
      } else if (rec.classification === 'uncertain' && rec.detectedOptions.length === 1) {
        effectiveOption = rec.detectedOptions[0].toUpperCase();
        effectiveClass = 'uncertain';
      } else {
        effectiveOption = null;
        effectiveClass = 'blank';
      }
    }

    let outcome: QuestionEvaluationDetail['outcome'] = 'unanswered';
    let marksAwarded = 0;

    if (effectiveClass === 'multiple') {
      multipleMarkedCount++;
      outcome = 'multiple_marked';
      if (config.multipleMarkPolicy === 'treat_as_wrong') {
        wrongCount++;
        negativeMarks += config.negativeMarksPerWrong;
        marksAwarded = -config.negativeMarksPerWrong;
      } else if (config.multipleMarkPolicy === 'flag_for_review') {
        hasUnresolvedMultipleMarks = true;
        marksAwarded = 0;
      } else {
        marksAwarded = 0;
      }
    } else if (!effectiveOption) {
      unansweredCount++;
      outcome = 'unanswered';
      marksAwarded = config.unansweredMarks;
      marksBeforeNegative += config.unansweredMarks;
    } else if (officialCorrect && effectiveOption === officialCorrect) {
      correctCount++;
      outcome = 'correct';
      marksAwarded = config.marksPerCorrect;
      marksBeforeNegative += config.marksPerCorrect;
    } else {
      wrongCount++;
      outcome = 'wrong';
      negativeMarks += config.negativeMarksPerWrong;
      marksAwarded = -config.negativeMarksPerWrong;
    }

    questionBreakdown.push({
      questionNumber: q,
      selectedOption: effectiveOption,
      correctOption: officialCorrect,
      classification: effectiveClass,
      isOverridden,
      outcome,
      marksAwarded: round2(marksAwarded),
      confidence: rec ? round2(rec.confidence) : 1,
    });
  }

  const roundedBeforeNeg = round2(marksBeforeNegative);
  const roundedNegative = round2(negativeMarks);
  const finalMarks = round2(roundedBeforeNeg - roundedNegative);
  const maxMarks = round2(config.totalQuestions * config.marksPerCorrect);
  const rawPct = maxMarks > 0 ? (finalMarks / maxMarks) * 100 : 0;
  const percentage = round2(rawPct);
  const resultStatus: 'PASS' | 'FAIL' = percentage >= config.passPercentage ? 'PASS' : 'FAIL';

  return {
    totalQuestions: config.totalQuestions,
    correctCount,
    wrongCount,
    unansweredCount,
    multipleMarkedCount,
    marksBeforeNegative: roundedBeforeNeg,
    negativeMarks: roundedNegative,
    finalMarks,
    maxMarks,
    percentage,
    resultStatus,
    hasUnresolvedMultipleMarks,
    questionBreakdown,
  };
}
