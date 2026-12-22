(() => {
  const dialog = document.querySelector('.docs-search');
  const input = dialog.querySelector('input');
  const status = dialog.querySelector('[role="status"]');
  const results = dialog.querySelector('.search-results');
  const url = '../search.json' + new URL(document.currentScript.src).search;
  let index;

  function update() {
    results.replaceChildren();
    if (!index) return;
    const query = input.value.trim().toLowerCase();
    const terms = query.split(/\s+/);
    const matches = [];
    for (const entry of index) {
      const label = entry.heading || entry.title;
      if (!query && entry.heading) continue;
      const title = label.toLowerCase();
      if (!terms.every((term) => entry.content.includes(term))) continue;
      const score =
        title === query ? 3 : title.startsWith(query) ? 2 : title.includes(query) ? 1 : 0;
      matches.push({ entry, label, score });
    }
    matches.sort((a, b) => b.score - a.score);
    status.textContent = !query
      ? 'Browse chapters'
      : matches.length
        ? matches.length + ' results'
        : 'No matches. Try another term.';
    for (const { entry, label } of matches) {
      const link = document.createElement('a');
      link.href = entry.href;
      link.textContent = label;
      if (entry.heading) {
        const chapter = document.createElement('small');
        chapter.textContent = entry.title;
        link.append(chapter);
      }
      results.append(link);
    }
    results.scrollTop = 0;
  }

  async function openSearch() {
    if (dialog.open) return;
    const menu = document.querySelector('.dnm-toggle[aria-expanded="true"]');
    if (menu) menu.click();
    dialog.showModal();
    input.select();
    if (index) return;
    status.textContent = 'Loading chapters…';
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(response.statusText);
      index = (await response.json()).map(({ title, heading, href, text }) => ({
        title,
        heading,
        href,
        content: [title, heading, text].join(' ').toLowerCase(),
      }));
      update();
    } catch {
      status.textContent = 'Search unavailable. Close and reopen to retry.';
    }
  }

  document.querySelector('.search-open').addEventListener('click', openSearch);
  input.addEventListener('input', update);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      results.querySelector('a')?.click();
    }
  });
  results.addEventListener('click', (event) => {
    if (event.target.closest('a')) dialog.close();
  });
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      openSearch();
    }
  });
})();
