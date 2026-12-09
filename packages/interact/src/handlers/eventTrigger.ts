import type {
  TimeEffect,
  StateEffect,
  HandlerObjectMap,
  EffectBase,
  InteractOptions,
  EventTriggerConfig,
  EventTriggerConfigEnterLeave,
  EventTriggerParams,
} from '../types';
import { addHandlerToMap, removeElementFromHandlerMap } from './utilities';
import { createTimeEffectHandler, createTransitionHandler } from './effectHandlers';

const handlerMap = new WeakMap() as HandlerObjectMap;

type EventHandler = (event: Event) => void;

function createFocusListener(source: HTMLElement, handler: EventHandler): EventListener {
  return (e: Event) => {
    const ev = e as FocusEvent;
    if (!source.contains(ev.relatedTarget as HTMLElement)) {
      handler(ev);
    }
  };
}

function createClickListener(handler: EventHandler): EventListener {
  return (e: Event) => {
    const ev = e as MouseEvent;
    // Safari sends a pointer's click as a MouseEvent without pointerType; its click count (detail) still marks it.
    // A keyboard-synthesized click has neither, and the keydown listener handles it
    if ((ev as PointerEvent).pointerType || ev.detail > 0) {
      handler(ev);
    }
  };
}

function createKeydownListener(handler: EventHandler): EventListener {
  return (e: Event) => {
    const ev = e as KeyboardEvent;
    if (ev.code === 'Space') {
      ev.preventDefault();
      handler(ev);
    } else if (ev.code === 'Enter') {
      handler(ev);
    }
  };
}

const LISTENER_FACTORY_BY_EVENT_TYPE: Partial<
  Record<string, (source: HTMLElement, handler: EventHandler) => EventListener>
> = {
  focusin: (source, handler) => createFocusListener(source, handler),
  focusout: (source, handler) => createFocusListener(source, handler),
  click: (_source, handler) => createClickListener(handler),
  keydown: (_source, handler) => createKeydownListener(handler),
};

function getListenerForEventType(
  event: string,
  source: HTMLElement,
  handler: EventHandler,
): EventListener {
  const factory = LISTENER_FACTORY_BY_EVENT_TYPE[event];
  return factory ? factory(source, handler) : (e: Event) => handler(e);
}

type GenericEventConfig = {
  toggle?: string[];
  enter?: string[];
  leave?: string[];
};

function isEnterLeaveConfigShape(
  config: EventTriggerConfig,
): config is EventTriggerConfigEnterLeave {
  return (
    typeof config === 'object' && !Array.isArray(config) && ('enter' in config || 'leave' in config)
  );
}

function createGenericEventConfig(config: EventTriggerConfig): GenericEventConfig {
  if (typeof config === 'string') {
    return { toggle: [config] };
  }
  if (Array.isArray(config)) {
    return { toggle: [...config] };
  }
  if (isEnterLeaveConfigShape(config)) {
    const enter = config.enter ? [...config.enter] : [];
    const leave = config.leave ? [...config.leave] : [];
    return { enter, leave };
  }
  return {};
}

function isEnterLeaveMode(genericConfig: GenericEventConfig): boolean {
  return !!(genericConfig.enter?.length || genericConfig.leave?.length);
}

function getEnterLeaveConfig(
  genericConfig: GenericEventConfig,
): EventTriggerConfigEnterLeave | undefined {
  return isEnterLeaveMode(genericConfig)
    ? { enter: genericConfig.enter ?? [], leave: genericConfig.leave ?? [] }
    : undefined;
}

// A touch tap fires mouseenter and focus only when it lands on a new element, so a second tap on the same element
// never reaches the leave events. This turns the tap's click into the missing leave, and into an enter after one.
function addTouchTapToggle(
  source: HTMLElement,
  signal: AbortSignal,
  enter: string[],
  leave: string[],
  handler: EventHandler,
) {
  let isEntered = false;
  let enteredByThisTap = false;
  let isTouchTap = false;

  const track = (events: string[], onEvent: () => void) =>
    events.forEach((eventType) =>
      source.addEventListener(eventType, onEvent, { passive: true, signal }),
    );

  track(enter, () => {
    isEntered = true;
    enteredByThisTap = true;
  });
  track(leave, () => {
    isEntered = false;
  });
  source.addEventListener(
    'pointerdown',
    (e) => {
      isTouchTap = (e as PointerEvent).pointerType === 'touch';
      enteredByThisTap = false;
    },
    { passive: true, signal },
  );
  source.addEventListener(
    'click',
    () => {
      const wasTouchTap = isTouchTap;
      isTouchTap = false;
      if (!wasTouchTap || enteredByThisTap) {
        return;
      }
      isEntered = !isEntered;
      handler(new Event(isEntered ? enter[0] : leave[0]));
    },
    { passive: true, signal },
  );
}

function addEventTriggerHandler(
  source: HTMLElement,
  target: HTMLElement,
  effect: (TimeEffect | StateEffect) & EffectBase,
  options: EventTriggerParams,
  { targetController, selectorCondition, animation: preCreatedAnimation }: InteractOptions,
) {
  const genericConfig = createGenericEventConfig(options.eventConfig);
  const isTransition =
    (effect as StateEffect).transition || (effect as StateEffect).transitionProperties;

  const enterLeave = getEnterLeaveConfig(genericConfig);

  let handler: EventHandler | null;
  let effectCleanup: (() => void) | undefined;
  let once = false;

  if (isTransition) {
    handler = createTransitionHandler(
      target,
      targetController!,
      effect as StateEffect & EffectBase & { effectId: string },
      selectorCondition,
      enterLeave,
    );
  } else {
    const timeEffectHandler = createTimeEffectHandler(
      target,
      effect as TimeEffect & EffectBase,
      selectorCondition,
      enterLeave,
      preCreatedAnimation,
    );
    handler = timeEffectHandler?.handler ?? null;
    effectCleanup = timeEffectHandler?.cleanup;
    once = (effect as TimeEffect).triggerType === 'once';
  }

  if (!handler) {
    return;
  }

  const resolvedHandler = handler;
  const controller = new AbortController();

  function addListener(element: HTMLElement, event: string, options?: AddEventListenerOptions) {
    const fn = getListenerForEventType(event, source, resolvedHandler);
    element.addEventListener(event, fn, { ...options, signal: controller.signal });
  }

  const cleanup = () => {
    controller.abort();
    effectCleanup?.();
  };

  const handlerObj = { source, target, cleanup };
  addHandlerToMap(handlerMap, source, handlerObj);
  addHandlerToMap(handlerMap, target, handlerObj);

  if (enterLeave) {
    const enter = genericConfig.enter!;
    const leaveEvents = genericConfig.leave!;

    enter.forEach((eventType) => {
      if (eventType === 'focusin') {
        source.tabIndex = 0;
      }
      addListener(source, eventType, { passive: true, once });
    });

    const isToggle =
      !(effect as StateEffect).stateAction || (effect as StateEffect).stateAction === 'toggle';
    const addLeaveListeners = isTransition
      ? isToggle
      : (effect as TimeEffect).triggerType !== 'once';

    if (addLeaveListeners) {
      leaveEvents.forEach((eventType) => {
        if (eventType === 'focusout') {
          addListener(source, eventType, { once });
          return;
        }
        addListener(source, eventType, { passive: true });
      });

      if (options.toggleOnTouchTap) {
        addTouchTapToggle(source, controller.signal, enter, leaveEvents, resolvedHandler);
      }
    }
  } else {
    const events = genericConfig.toggle ?? [];
    events.forEach((eventType) => {
      const passive = eventType !== 'keydown';
      const opts = { once, passive };
      addListener(source, eventType, opts);
    });
  }
}

function removeEventTriggerHandler(element: HTMLElement) {
  removeElementFromHandlerMap(handlerMap, element);
}

export default {
  add: addEventTriggerHandler,
  remove: removeEventTriggerHandler,
};
