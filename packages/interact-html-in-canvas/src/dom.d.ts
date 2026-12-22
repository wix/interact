// The HTML-in-Canvas API, which TypeScript's DOM lib does not have yet.

interface CanvasPaintEvent extends Event {
  readonly changedElements: readonly Element[];
}

interface HTMLElementEventMap {
  paint: CanvasPaintEvent;
}

interface HTMLCanvasElement {
  content: string;
  requestPaint(): void;
  updateElementGeometry(
    element: Element,
    options?: {
      canvasTransform?: DOMMatrixInit;
      canvasClip?: DOMRectInit;
      preserveHitTestOrder?: boolean;
    },
  ): void;
  clearElementGeometry(element: Element): void;
  getElementTransform(element: Element): DOMMatrix;
  getElementImageDefaultSize(element: Element): {
    width: number;
    height: number;
  };
}

interface DrawElementImageOptions {
  preserveElementGeometry?: boolean;
}

interface CanvasRenderingContext2D {
  drawElementImage(
    element: Element,
    ...args: [...rect: number[], options: DrawElementImageOptions]
  ): void;
}

interface TexElementSubImage2D {
  texElementSubImage2D(
    target: GLenum,
    level: GLint,
    xoffset: GLint,
    yoffset: GLint,
    element: Element,
    config?: {
      sx?: number;
      sy?: number;
      swidth?: number;
      sheight?: number;
      width?: number;
      height?: number;
    },
  ): void;
}

interface WebGLRenderingContext extends TexElementSubImage2D {}
interface WebGL2RenderingContext extends TexElementSubImage2D {}

// State-preserving moves, in Chrome 133 and newer. TypeScript 5.9's DOM lib does not have it.
interface Element {
  moveBefore(node: Node, child: Node | null): void;
}
