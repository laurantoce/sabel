import { exec, select } from '#lib/db/index.ts';
import type { Suggestion } from './parse.ts';

export interface SuggestionSet {
  id: string;
  question: string;
  createdAt: string;
  suggestions: Suggestion[];
}

const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);

/** The stored JSON back into suggestions; a damaged row gives none rather than an error. */
export function suggestionsFromJson(json: unknown): Suggestion[] {
  try {
    const list: unknown = JSON.parse(String(json));
    if (!Array.isArray(list)) return [];
    return list.map((s) => ({
      title: String(s?.title ?? ''),
      garmentIds: strings(s?.garmentIds),
      reasoning: String(s?.reasoning ?? ''),
      season: typeof s?.season === 'string' ? s.season : null,
      occasion: typeof s?.occasion === 'string' ? s.occasion : null
    }));
  } catch {
    return [];
  }
}

export async function addSuggestionSet(
  question: string,
  suggestions: Suggestion[]
): Promise<SuggestionSet> {
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  await exec(
    'INSERT INTO suggestions (id, question, result, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    [id, question.trim() || null, JSON.stringify(suggestions), createdAt, createdAt]
  );
  return { id, question: question.trim(), createdAt, suggestions };
}

/** Newest first. */
export async function listSuggestionSets(): Promise<SuggestionSet[]> {
  const rows = await select('SELECT * FROM suggestions ORDER BY created_at DESC');
  return rows.map((r) => ({
    id: String(r.id),
    question: typeof r.question === 'string' ? r.question : '',
    createdAt: String(r.created_at),
    suggestions: suggestionsFromJson(r.result)
  }));
}

// ponytail: a hard delete; sync will need a tombstone here, like the other tables.
export async function deleteSuggestionSet(id: string): Promise<void> {
  await exec('DELETE FROM suggestions WHERE id = ?', [id]);
}
