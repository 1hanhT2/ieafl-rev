/**
 * Pure localStorage preference & draft helpers extracted from `src/workspace.ts`.
 */
import type { DraftKind } from './types';

export function readPreference(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writePreference(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage errors (private browsing / quota)
  }
}

export function draftKey(uid: string | undefined, kind: DraftKind, id: string): string {
  return `ieafl_draft_${uid || 'anon'}_${kind}_${id}`;
}

export function readDraft<T>(uid: string | undefined, kind: DraftKind, id: string): T | null {
  try {
    const raw = localStorage.getItem(draftKey(uid, kind, id));
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}
