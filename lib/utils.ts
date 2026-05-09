export function createId(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function todayISO() {
  const now = new Date();
  const year = now.getFullYear();
  const month = `${now.getMonth() + 1}`.padStart(2, "0");
  const day = `${now.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function cleanText(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

export function normalizeForMatch(value: string) {
  return cleanText(value)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\b(the|a|an|to|了|的|我|and|or)\b/g, "")
    .trim();
}

export function uniqueClean(values: string[]) {
  const seen = new Set<string>();
  const output: string[] = [];

  values.forEach((value) => {
    const cleaned = cleanText(value);
    const key = normalizeForMatch(cleaned);
    if (cleaned && !seen.has(key)) {
      seen.add(key);
      output.push(cleaned);
    }
  });

  return output;
}

export function sortByCountDesc<T extends { count: number; updatedAt: string }>(items: T[]) {
  return [...items].sort((a, b) => b.count - a.count || b.updatedAt.localeCompare(a.updatedAt));
}

export function formatCount(count: number) {
  return count > 1 ? `x${count}` : "x1";
}
