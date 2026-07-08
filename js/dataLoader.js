// Minimal CSV loader + parser (numeric columns).
// Files are fetched relative to index.html, so the app must be served over HTTP
// (see README). Results are cached so repeated hovers don't re-fetch.

const cache = new Map();

/**
 * Parse CSV text into { columns: [...names], rows: [{name: value, ...}], data: [[..]] }.
 * All values are parsed as floats.
 */
export function parseCSV(text) {
  const lines = text.trim().split(/\r?\n/).filter((l) => l.length > 0);
  const columns = lines[0].split(",").map((s) => s.trim());
  const rows = [];
  const data = [];
  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i].split(",");
    const values = parts.map((p) => parseFloat(p));
    data.push(values);
    const obj = {};
    columns.forEach((c, j) => (obj[c] = values[j]));
    rows.push(obj);
  }
  return { columns, rows, data };
}

/** Fetch + parse a CSV file, with caching. */
export async function loadCSV(path) {
  if (cache.has(path)) return cache.get(path);
  const promise = fetch(path)
    .then((resp) => {
      if (!resp.ok) throw new Error(`Failed to load ${path}: ${resp.status}`);
      return resp.text();
    })
    .then((text) => parseCSV(text));
  cache.set(path, promise);
  return promise;
}

/** Extract two numeric columns as an array of [x, y] pairs. */
export function xyFrom(parsed, xCol, yCol) {
  return parsed.rows.map((r) => [r[xCol], r[yCol]]);
}
