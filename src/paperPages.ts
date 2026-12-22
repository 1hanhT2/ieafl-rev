export function renderPaperPages(paths: string[] = [], title = 'Question paper'): string {
  return paths.map((path, index) => {
    if (!/^\/papers\/[a-z0-9/-]+\.(?:jpg|png)$/i.test(path)) return '';
    const label = `${title.replace(/[&"<>]/g, '')}, page ${index + 1}`;
    return `<a class="ws-paper-page" href="${path}" target="_blank" rel="noopener" title="Open full-size page">
      <img loading="lazy" src="${path}" alt="${label}"/>
    </a>`;
  }).join('');
}
