import { improvementPlan } from './scores.ts';
import type { AcademyLesson, ScoreResult } from './types.ts';

export const ACADEMY_LESSONS: readonly AcademyLesson[] = [
  {
    id: 'income-regularity',
    indicator: 'I1',
    title: 'Keep your weekly income steady',
    durationSeconds: 150,
    audioAvailable: true,
    textAvailable: true,
    quiz: [{ question: 'Which week had no sale?', answer: 'The empty week in your records' }],
    nativeReview: 'pending',
  },
  {
    id: 'expense-control',
    indicator: 'I2',
    title: 'Know your three biggest expenses',
    durationSeconds: 170,
    audioAvailable: true,
    textAvailable: true,
    quiz: [{ question: 'What is margin?', answer: 'What stays after expenses' }],
    nativeReview: 'pending',
  },
  {
    id: 'record-completeness',
    indicator: 'I3',
    title: 'Keep proof for every entry',
    durationSeconds: 160,
    audioAvailable: true,
    textAvailable: true,
    quiz: [{ question: 'Which grade is a receipt photo?', answer: 'Grade 2' }],
    nativeReview: 'pending',
  },
  {
    id: 'collection-discipline',
    indicator: 'I4',
    title: 'Get paid on time',
    durationSeconds: 180,
    audioAvailable: true,
    textAvailable: true,
    quiz: [{ question: 'What should every credit sale have?', answer: 'A due date' }],
    nativeReview: 'pending',
  },
  {
    id: 'proof-quality',
    indicator: 'R2',
    title: 'Stronger proof, stronger file',
    durationSeconds: 150,
    audioAvailable: true,
    textAvailable: true,
    quiz: [{ question: 'Which sale is grade 3?', answer: 'A released Wassla Pay order' }],
    nativeReview: 'pending',
  },
  {
    id: 'declared-commitments',
    indicator: 'R4',
    title: 'Understand declared commitments',
    durationSeconds: 140,
    audioAvailable: true,
    textAvailable: true,
    quiz: [{ question: 'What does declared mean?', answer: 'Not verified yet' }],
    nativeReview: 'pending',
  },
  {
    id: 'file-completeness',
    indicator: 'R5',
    title: 'Complete your financing file',
    durationSeconds: 150,
    audioAvailable: true,
    textAvailable: true,
    quiz: [{ question: 'How many file items are there?', answer: 'Seven' }],
    nativeReview: 'pending',
  },
];

export class AcademyService {
  private readonly completed = new Set<string>();

  recommend(scores: readonly ScoreResult[]): AcademyLesson | undefined {
    const gaps = scores
      .filter((score) => score.available)
      .flatMap((score) => improvementPlan(score, { exclude: ['R1'] }))
      .sort((left, right) => right.potentialPoints - left.potentialPoints);
    const weakest = gaps[0]?.indicator;
    return (
      ACADEMY_LESSONS.find((lesson) => lesson.indicator === weakest) ??
      ACADEMY_LESSONS.find((lesson) => lesson.indicator === 'I3')
    );
  }

  complete(lessonId: string): { completed: boolean; progress: number } {
    if (!ACADEMY_LESSONS.some((lesson) => lesson.id === lessonId)) {
      throw new Error('unknown lesson');
    }
    this.completed.add(lessonId);
    return { completed: true, progress: this.completed.size / ACADEMY_LESSONS.length };
  }

  progress(): number {
    return this.completed.size / ACADEMY_LESSONS.length;
  }
}
