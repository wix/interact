import { ContextManager } from './ContextManager';

export { ContextManager };

export const contextManager = new ContextManager();

export type {
  ContextAttributesOf,
  ContextCurrentState,
  ContextManagerOptions,
  ContextOf,
  ContextShouldState,
  ContextType,
  Scene,
  SceneCleanup,
} from './types';
