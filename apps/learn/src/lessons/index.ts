import { cardLesson } from './card';
import type { LessonDefinition } from './types';

export const lessons: LessonDefinition[] = [cardLesson];

export function getLesson(id: string): LessonDefinition | undefined {
  return lessons.find((lesson) => lesson.id === id);
}

export { STEPS, type LessonDefinition, type LessonStep, type StepId } from './types';
