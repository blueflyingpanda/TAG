import { useState } from 'react';
import Papa from 'papaparse';
import readXlsxFile from 'read-excel-file';
import { useLocale } from '../contexts/LocaleContext';
import { validateRows, type ImportedWord, type ImportResult } from '../utils/wordImport';

export default function WordFileImport({ existing, onImport }: { existing: ImportedWord[]; onImport: (words: ImportedWord[]) => void }) {
  const { locale } = useLocale();
  const ru = locale === 'ru';
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [filename, setFilename] = useState('');
  async function load(file: File) {
    setBusy(true); setError(''); setNotice(''); setPreview(null); setFilename(file.name);
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error('Maximum file size: 5 MB');
      let rows: unknown[][];
      if (/\.csv$/i.test(file.name)) {
        const content = await file.text();
        if (!content.trim()) throw new Error(ru ? 'Файл пуст или не содержит слов.' : 'The file is empty or contains no words.');
        const parsed = Papa.parse<string[]>(content, { skipEmptyLines: 'greedy' });
        if (parsed.errors.length) throw new Error(parsed.errors[0].message);
        rows = parsed.data;
      } else if (/\.xlsx$/i.test(file.name)) {
        rows = await readXlsxFile(file);
      } else throw new Error('Only CSV and XLSX are supported');
      setPreview(validateRows(rows, existing, ru));
    } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
    finally { setBusy(false); }
  }
  return <div className="mb-4 space-y-3 rounded-game border border-text/15 p-4">
    <p className="font-semibold">{ru ? 'Импорт CSV / Excel' : 'Import CSV / Excel'}</p>
    <p className="text-sm text-text/60">{ru ? 'Столбцы: word, difficulty (1–5). Максимум 5 МБ.' : 'Columns: word, difficulty (1–5). Maximum 5 MB.'}</p>
    <div className="flex flex-wrap gap-4 text-sm underline">
      <a href={`${import.meta.env.BASE_URL}templates/words.csv`} download>{ru ? 'Шаблон CSV' : 'CSV template'}</a>
      <a href={`${import.meta.env.BASE_URL}templates/words.xlsx`} download>{ru ? 'Шаблон Excel' : 'Excel template'}</a>
    </div>
    <input aria-label={ru ? 'Файл слов' : 'Word file'} type="file" accept=".csv,.xlsx" disabled={busy} onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void load(file); }} className="block max-w-full text-sm" />
    {busy && <p role="status">{ru ? 'Чтение файла…' : 'Reading file…'}</p>}
    {error && <p role="alert" className="text-sm text-error">{ru ? 'Ошибка импорта: ' : 'Import error: '}{error}</p>}
    {notice && <p role="status" className="text-sm">{notice}</p>}
    {preview && <div className="space-y-2">
      <p role="status" className="text-sm">{filename}: {preview.words.length} {ru ? 'слов; пропущено дубликатов:' : 'words; duplicates skipped:'} {preview.duplicates}</p>
      {preview.duplicates > 0 && <p role="status" className="text-sm text-error">{ru ? 'Дубликаты исключены из импорта' : 'Duplicates excluded from import'} ({preview.duplicates}): {preview.duplicateWords.join(', ')}</p>}
      {!preview.words.length && <p role="status" className="text-sm">{ru ? 'Нет новых слов для добавления.' : 'No new words to add.'}</p>}
      <div className="max-h-48 overflow-auto"><table className="w-full text-left text-sm"><thead><tr><th>Word</th><th>Difficulty</th></tr></thead><tbody>{preview.words.map(w => <tr key={w.text}><td>{w.text}</td><td>{w.difficulty}</td></tr>)}</tbody></table></div>
      <div className="flex gap-3"><button type="button" disabled={!preview.words.length} className="rounded-game bg-success disabled:opacity-50 px-4 py-2 text-white" onClick={() => { const seen = new Set(existing.map(w => w.text.trim().toLowerCase())); const added = preview.words.filter(w => !seen.has(w.text.toLowerCase())); const skipped = [...preview.duplicateWords, ...preview.words.filter(w => seen.has(w.text.toLowerCase())).map(w => w.text)]; onImport(added); setNotice(`${ru ? 'Добавлено слов' : 'Words added'}: ${added.length}. ${ru ? 'Дубликатов исключено' : 'Duplicates excluded'}: ${skipped.length}${skipped.length ? ` (${skipped.join(', ')})` : ''}.`); setPreview(null); }}>{ru ? 'Добавить слова' : 'Add words'}</button><button type="button" onClick={() => setPreview(null)}>{ru ? 'Отмена' : 'Cancel'}</button></div>
    </div>}
  </div>;
}
