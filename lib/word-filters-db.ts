import { one, run } from "./db";
import { EMPTY_FILTERS, wordFiltersSchema, type WordFilters } from "./word-filters";

const KEY = "wordFilters"; // JSON en la tabla settings (getPricing ignora esta clave)

export async function getWordFilters(): Promise<WordFilters> {
  const row = await one<{ value: string }>("SELECT value FROM settings WHERE key=?", [KEY]);
  if (!row) return EMPTY_FILTERS;
  try {
    return wordFiltersSchema.parse(JSON.parse(row.value));
  } catch {
    return EMPTY_FILTERS;
  }
}

export async function saveWordFilters(f: WordFilters) {
  await run("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", [KEY, JSON.stringify(f)]);
}
