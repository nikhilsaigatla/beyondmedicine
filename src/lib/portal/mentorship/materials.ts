import source from "./curriculum.json";

export type Slide = {
  t: string;
  h?: string;
  k?: string;
  b?: (string | string[])[];
  items?: string[];
  q?: string;
  s?: string[];
  l?: { h: string; b: (string | string[])[] };
  r?: { h: string; b: (string | string[])[] };
  ex?: string;
  min?: number;
  o?: string[];
  a?: number;
  e?: string;
};
export type Meeting = Omit<(typeof source.meetings)[number], "slides"> & { slides: Slide[] };
export type ResourceTemplate = (typeof source.templates)[number];
export type Rubric = (typeof source.rubrics)[number];
export const curriculum = source as Omit<typeof source, "meetings"> & { meetings: Meeting[] };

export function rubricReport(rubric: Rubric, scores: number[], comments: string[]) {
  if (
    scores.length !== rubric.rows.length ||
    scores.some((n) => !Number.isInteger(n) || n < 1 || n > 4)
  )
    throw new Error("Choose a score for every criterion.");
  const average = scores.reduce((sum, n) => sum + n, 0) / scores.length;
  return {
    grade: `${average.toFixed(2)}/4`,
    feedback: `${rubric.name}\n${rubric.rows.map((row, i) => `${row[0]}: ${scores[i]}/4 — ${row[5 - scores[i]]}${comments[i]?.trim() ? `\n${comments[i].trim()}` : ""}`).join("\n\n")}`,
  };
}

/** Fisher–Yates avoids the biased sort comparator used by the prototype. */
export function makeGroups(names: string[], size: number, random = Math.random) {
  if (!Number.isInteger(size) || size < 2 || size > 12) throw new Error("Group size must be 2–12.");
  const shuffled = names.map((n) => n.trim()).filter(Boolean);
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const groups: string[][] = Array.from({ length: Math.ceil(shuffled.length / size) }, () => []);
  shuffled.forEach((name, i) => groups[i % groups.length].push(name));
  return groups;
}
