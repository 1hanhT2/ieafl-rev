/// <reference types="vite/client" />

declare module 'virtual:ieafl-practice-collections' {
  export const collections: {
    recentIeltsActuals: typeof import('./data/recentIeltsActuals.json');
    necMockPapers: typeof import('./data/necMockPapers.json');
    necMockPapers2: typeof import('./data/necMockPapers2.json');
    hsg2024Papers: typeof import('./data/hsg2024Papers.json');
    dhbbMorePapers: typeof import('./data/dhbbMorePapers.json');
    addedHsgPapers: typeof import('./data/addedHsgPapers.json');
    dtqgPapers: typeof import('./data/dtqgPapers.json');
    olympic2023Papers: typeof import('./data/olympic2023Papers.json');
  };
  export const transcribed: Array<{
    paper: import('./transcribedIngest').TranscribedHsgqgMeta;
    readingTests: import('./workspaceData').ReadingTest[];
    writingPrompts: import('./workspaceData').WritingPrompt[];
  }>;
  export const tests: Record<string, {
    count: { count: number; unit: 'Q' | 'task' };
    load(): Promise<{ default: Record<string, unknown> }>;
  }>;
}
