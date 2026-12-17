// Leave the same selectable, copyable code in browsers without Custom Highlights.
if (window.CSS?.highlights && window.Highlight) {
  const groups = new Map();
  for (const code of document.querySelectorAll('code[data-highlights]')) {
    for (const [color, offsets] of Object.entries(JSON.parse(code.dataset.highlights))) {
      if (!groups.has(color)) groups.set(color, new Highlight());
      for (const [start, end] of offsets) {
        const range = new Range();
        range.setStart(code.firstChild, start);
        range.setEnd(code.firstChild, end);
        groups.get(color).add(range);
      }
    }
  }
  for (const [color, group] of groups) CSS.highlights.set(`syntax-${color}`, group);
}
