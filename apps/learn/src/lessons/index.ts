import { cardLesson } from './card';
import { navMenuLesson } from './nav-menu';
import { headerLesson } from './header';
import { carouselLesson } from './carousel';
import { cardListLesson } from './card-list';
import { cardGridLesson } from './card-grid';
import { heroSectionLesson } from './hero-section';
import { figureLesson } from './figure';
import type { LessonDefinition } from './types';

/** One lesson per shared scene, in pairs that build on each other. */
export const lessons: LessonDefinition[] = [
  cardLesson,
  navMenuLesson,
  headerLesson,
  carouselLesson,
  cardListLesson,
  cardGridLesson,
  heroSectionLesson,
  figureLesson,
];

export function getLesson(id: string): LessonDefinition | undefined {
  return lessons.find((lesson) => lesson.id === id);
}

export {
  STEPS,
  type Exercise,
  type ExerciseEdit,
  type LessonDefinition,
  type LessonStep,
  type StepId,
} from './types';
