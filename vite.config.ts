import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { practiceDataPlugin } from './scripts/practiceDataPlugin';

const rootDir = dirname(fileURLToPath(import.meta.url));

interface ImportmapTable {
  exact: Map<string, string>;
  prefixes: Array<[string, string]>;
}

function parseImportmaps(htmlInputs: Record<string, string>): ImportmapTable {
  const exact = new Map<string, string>();
  const prefixes: Array<[string, string]> = [];
  const re = /<script\b[^>]*\btype\s*=\s*['"]importmap['"][^>]*>([\s\S]*?)<\/script>/gi;
  for (const file of Object.values(htmlInputs)) {
    try {
      const html = readFileSync(file, 'utf-8');
      let match: RegExpExecArray | null;
      while ((match = re.exec(html)) !== null) {
        const parsed = JSON.parse(match[1]);
        const imports = parsed && typeof parsed.imports === 'object' ? parsed.imports : {};
        for (const [key, val] of Object.entries(imports)) {
          if (typeof val !== 'string') continue;
          if (key.endsWith('/')) {
            prefixes.push([key, val]);
          } else {
            exact.set(key, val);
          }
        }
      }
    } catch {
      // Ignore malformed importmap blocks.
    }
  }
  return { exact, prefixes };
}

function resolveImportmapSpecifier(id: string, table: ImportmapTable): string | null {
  if (table.exact.has(id)) {
    return table.exact.get(id) ?? null;
  }
  for (const [prefix, targetPrefix] of table.prefixes) {
    if (id.startsWith(prefix)) {
      return targetPrefix + id.slice(prefix.length);
    }
  }
  return null;
}

function hoistImportmapsFirst(html: string): string {
  const importmapRe = /<script\b[^>]*\btype\s*=\s*['"]importmap['"][^>]*>[\s\S]*?<\/script>/gi;
  const blocks: string[] = [];
  const stripped = html.replace(importmapRe, (m) => {
    blocks.push(m);
    return '';
  });
  if (blocks.length === 0) return html;
  const headMatch = /<head\b[^>]*>/i.exec(stripped);
  if (!headMatch) {
    return blocks.join('\n') + '\n' + stripped;
  }
  const insertPos = headMatch.index + headMatch[0].length;
  return (
    stripped.slice(0, insertPos) +
    '\n  ' +
    blocks.join('\n  ') +
    stripped.slice(insertPos)
  );
}

function aisSyncStaticAndImportmapPlugin(table: ImportmapTable): Plugin {
  return {
    name: 'ais-sync-static-and-importmap',
    enforce: 'pre',
    resolveId(id: string) {
      const mapped = resolveImportmapSpecifier(id, table);
      if (!mapped) return null;
      if (
        mapped.startsWith('http://') ||
        mapped.startsWith('https://') ||
        mapped.startsWith('//') ||
        mapped.startsWith('data:')
      ) {
        return { id: mapped, external: true };
      }
      return { id, external: true };
    },
    transformIndexHtml: {
      order: 'post',
      handler(html: string) {
        return hoistImportmapsFirst(html);
      },
    },
  };
}

const htmlInputs = { main: resolve(rootDir, 'index.html') };
const importmapTable = parseImportmaps(htmlInputs);

export default defineConfig({
  appType: 'mpa',
  base: './',
  plugins: [aisSyncStaticAndImportmapPlugin(importmapTable), practiceDataPlugin(rootDir)],
  optimizeDeps: {
    noDiscovery: true,
    include: [],
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
  },
  build: {
    assetsInlineLimit: 0,
    rollupOptions: {
      input: htmlInputs,
      external: (id: string) => resolveImportmapSpecifier(id, importmapTable) !== null,
    },
  },
});
