export type ImportedWord = { text: string; difficulty: number };
export type ImportResult = { words: ImportedWord[]; duplicates: number; duplicateWords: string[] };

export function validateRows(rows: unknown[][], existing: ImportedWord[] = [], ru = false): ImportResult {
  const empty = (row: unknown[]) => row.every(v => String(v ?? '').trim() === '');
  const emptyError = ru ? 'Файл пуст или не содержит слов.' : 'The file is empty or contains no words.';
  if (!rows.length || rows.every(empty)) throw new Error(emptyError);
  const header = rows[0]?.map(v => String(v ?? '').trim().toLowerCase());
  if (!header || header.length !== 2 || header[0] !== 'word' || header[1] !== 'difficulty') {
    throw new Error(ru ? 'Ожидаются столбцы word и difficulty.' : 'Expected columns: word, difficulty');
  }
  if (rows.slice(1).every(empty)) throw new Error(emptyError);
  const seen = new Set(existing.map(w => w.text.trim().toLowerCase()));
  const words: ImportedWord[] = [];
  const duplicateWords: string[] = [];
  rows.slice(1).forEach((row, index) => {
    if (empty(row)) return;
    const text = String(row[0] ?? '').trim();
    const difficulty = Number(row[1]);
    if (!Number.isInteger(difficulty) || difficulty < 1 || difficulty > 5 || typeof row[1] === 'boolean') {
      throw new Error(ru ? `Строка ${index + 2} (${text || 'без слова'}): сложность должна быть целым числом от 1 до 5.` : `Row ${index + 2} (${text || 'no word'}): difficulty must be an integer from 1 to 5.`);
    }
    if (row.slice(2).some(v => String(v ?? '').trim()) || !text || text.length > 64 || text.split(/\s+/).length > 10) {
      throw new Error(ru ? `Некорректные данные в строке ${index + 2}: слово должно содержать 1–64 символа, не более 10 слов, без лишних столбцов.` : `Invalid data in row ${index + 2}: word (1–64 characters, max 10 words), no extra columns.`);
    }
    const key = text.toLowerCase();
    if (seen.has(key)) { duplicateWords.push(text); return; }
    seen.add(key);
    words.push({ text, difficulty });
  });
  return { words, duplicates: duplicateWords.length, duplicateWords };
}
