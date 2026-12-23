export function renderPaperPages(paths: string[] = [], title = 'Question paper'): string {
  return paths.map((path, index) => {
    if (!/^\/papers\/[a-z0-9/-]+\.(?:jpg|png)$/i.test(path)) return '';
    const cleanTitle = title.replace(/[&"<>]/g, '');
    const isDiagram = path.startsWith('/papers/diagrams/');
    const className = isDiagram ? 'ws-paper-page ws-paper-diagram' : 'ws-paper-page';
    const linkTitle = isDiagram ? 'Open full-size diagram' : 'Open full-size page';
    const label = isDiagram ? `${cleanTitle} diagram` : `${cleanTitle}, page ${index + 1}`;
    return `<a class="${className}" href="${path}" target="_blank" rel="noopener" title="${linkTitle}">
      <img loading="lazy" src="${path}" alt="${label}"/>
    </a>`;
  }).join('');
}
