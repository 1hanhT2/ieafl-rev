import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { ingestTranscribedPaper, type RawTranscribedPaper } from '../src/transcribedIngest';

const manifestId = 'virtual:ieafl-practice-collections';
const paperPrefix = 'virtual:ieafl-practice-test/';
const collections = [
  'recentIeltsActuals', 'necMockPapers', 'necMockPapers2', 'hsg2024Papers',
  'dhbbMorePapers', 'addedHsgPapers', 'dtqgPapers', 'olympic2023Papers',
] as const;
const kinds = ['readingTests', 'listeningTests', 'writingPrompts'] as const;
type Kind = typeof kinds[number];
type Test = Record<string, unknown> & { id: string };

function itemCount(test: Test, kind: Kind) {
  const list = (value: unknown) => Array.isArray(value) ? value : [];
  if (kind === 'writingPrompts') {
    return { count: list(test.tasks ?? test.sections).length || 1, unit: 'task' };
  }
  const sections = list(test.sections);
  const questions = list(test.questions).length;
  const sectionCount = sections.reduce((total, section) =>
    total + list(section.items ?? section.keys ?? section.slots ?? section.statements ?? section.questions).length, 0);
  return { count: kind === 'readingTests' ? sectionCount || questions : questions || sectionCount, unit: 'Q' };
}

function metadata(test: Test, kind: Kind): Test {
  const { id, examId, sectionKey, title, source, durationSec, isMock, subtitle, groupId } = test;
  const shared = { id, examId, sectionKey, title, source, durationSec, isMock, subtitle, groupId };
  if (kind === 'writingPrompts') return { ...shared, task: test.task, minWords: test.minWords, prompt: '' };
  return { ...shared, paragraphs: [], questions: [], cues: [] };
}

export function practiceDataPlugin(rootDir: string): Plugin {
  const dataDir = resolve(rootDir, 'src/data');
  const transcribedDir = resolve(dataDir, 'transcribed');
  type Entry = { file: string; test: Test; count: ReturnType<typeof itemCount> };
  let snapshot: ReturnType<typeof collect> | undefined;

  function collect() {
    const entries = new Map<string, Entry>();
    function add(test: Test, kind: Kind, file: string) {
      if (entries.has(test.id)) throw new Error(`Duplicate practice test ID: ${test.id}`);
      entries.set(test.id, { file, test, count: itemCount(test, kind) });
      return metadata(test, kind);
    }
    const catalog = Object.fromEntries(collections.map(name => {
      const file = resolve(dataDir, `${name}.json`);
      const input = JSON.parse(readFileSync(file, 'utf8')) as
        Partial<Record<Kind, Test[]>> & { papers?: unknown };
      const parts = Object.fromEntries(kinds.map(kind => [kind, (input[kind] ?? []).map(test => {
        const normalized = name.startsWith('necMockPapers') ? { ...test, examId: 'hsg' } : test;
        if (kind === 'writingPrompts' && !normalized.tasks && Array.isArray(normalized.sections)) {
          const { sections, ...rest } = normalized;
          return add({ ...rest, tasks: sections }, kind, file);
        }
        return add(normalized, kind, file);
      })]));
      return [name, { ...parts, papers: input.papers }];
    }));
    const transcribed = readdirSync(transcribedDir)
      .filter(name => /^(hsgqg|selection)-.*\.json$/.test(name))
      .sort((a, b) => b.localeCompare(a))
      .map(name => {
        const file = resolve(transcribedDir, name);
        const raw = JSON.parse(readFileSync(file, 'utf8')) as RawTranscribedPaper;
        const { metadata: paper, listeningTests, readingTests, writingPrompts } = ingestTranscribedPaper(raw);
        return {
          paper,
          listeningTests: listeningTests.map(test => add({ ...test }, 'listeningTests', file)),
          readingTests: readingTests.map(test => add({ ...test }, 'readingTests', file)),
          writingPrompts: writingPrompts.map(test => add({ ...test }, 'writingPrompts', file)),
        };
      });
    return { catalog, transcribed, entries };
  }

  return {
    name: 'ieafl-practice-data',
    resolveId(id) {
      if (id === manifestId || id.startsWith(paperPrefix)) return `\0${id}`;
    },
    load(id) {
      if (id === `\0${manifestId}`) {
        const { catalog, transcribed, entries } = snapshot ??= collect();
        for (const { file } of entries.values()) this.addWatchFile(file);
        const loaders = Array.from(entries, ([testId, { count }]) =>
          `${JSON.stringify(testId)}:{ count:${JSON.stringify(count)}, load:()=>import(${JSON.stringify(paperPrefix + testId)}) }`);
        return `export const collections=${JSON.stringify(catalog)};
export const transcribed=${JSON.stringify(transcribed)};
export const tests={${loaders.join(',')}};`;
      }
      if (!id.startsWith(`\0${paperPrefix}`)) return;
      const entry = (snapshot ??= collect()).entries.get(id.slice(paperPrefix.length + 1));
      if (!entry) throw new Error(`Missing practice test module: ${id.slice(1)}`);
      this.addWatchFile(entry.file);
      return `export default ${JSON.stringify(entry.test)};`;
    },
    watchChange() { snapshot = undefined; },
  };
}
