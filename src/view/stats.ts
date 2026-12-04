/** Counts shown in the status bar. */
export interface DocStats {
  words: number;
  characters: number;
  lines: number;
}

const WORD = /[\p{L}\p{N}]+(?:['’_-][\p{L}\p{N}]+)*/gu;

/** Words are runs of letters/digits (so "##" and "---" don't count); characters are code points. */
export function countStats(text: string): DocStats {
  let characters = 0;
  let lines = 1;
  for (const ch of text) {
    characters++;
    if (ch === '\n') lines++;
  }
  return { words: text.match(WORD)?.length ?? 0, characters, lines };
}
