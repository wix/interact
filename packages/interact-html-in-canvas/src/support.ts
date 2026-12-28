/** Whether the browser has HTML-in-Canvas (Chrome 157 and newer). */
export const supportsHtmlInCanvas = (): boolean => {
  if (typeof document === 'undefined') {
    return false;
  }
  const canvas = document.createElement('canvas');
  canvas.setAttribute('content', 'drawable');
  return canvas.content === 'drawable';
};
