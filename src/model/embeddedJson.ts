export interface EmbeddedJson {
  values: unknown[];
  lastError: unknown;
}

function findObjectEnd(text: string, start: number): number {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const char = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "{") depth++;
    else if (char === "}") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

export function parseEmbeddedObjects(text: string): EmbeddedJson {
  const values: unknown[] = [];
  let lastError: unknown;
  let cursor = 0;
  while (cursor < text.length) {
    const start = text.indexOf("{", cursor);
    if (start === -1) break;
    const end = findObjectEnd(text, start);
    if (end === -1) {
      cursor = start + 1;
      continue;
    }
    try {
      values.push(JSON.parse(text.slice(start, end + 1)));
      cursor = end + 1;
    } catch (error) {
      lastError = error;
      cursor = start + 1;
    }
  }
  return { values, lastError };
}
