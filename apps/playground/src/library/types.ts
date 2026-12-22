export interface ComponentKey {
  key: string;
  label: string;
  isList?: boolean;
  parentKey?: string;
  listContainer?: string;
  listItemSelector?: string;
  selector?: string;
}

export interface ComponentDefinition {
  id: string;
  name: string;
  description: string;
  keys: ComponentKey[];
  html: string;
  css: string;
  /** Wires behaviour the markup needs (e.g. carousel buttons) and returns its cleanup. */
  setup?: (root: HTMLElement) => () => void;
}
