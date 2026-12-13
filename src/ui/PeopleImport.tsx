import { useMemo, useState, type ChangeEvent } from 'react';
import {
  IMPORT_FIELDS,
  importSummary,
  planPeopleImport,
  readSpreadsheet,
  restoreMapping,
  saveableMapping,
  type ImportField,
  type ImportMapping,
  type PersonRow,
  type SavedMapping,
  type SheetRows,
} from '../core';
import { savePeopleImport } from '../data';

const STORAGE_KEY = 'orchestra.peopleImportMapping';
const REQUIRED: readonly ImportField[] = ['firstName', 'lastName', 'status', 'primaryInstrument'];

function remembered(): SavedMapping | null {
  try {
    const text = window.localStorage.getItem(STORAGE_KEY);
    return text ? (JSON.parse(text) as SavedMapping) : null;
  } catch {
    return null;
  }
}

const ACTION_TEXT = { add: 'Add', change: 'Change', skip: 'Skip', error: 'Error' } as const;

interface Props {
  people: readonly PersonRow[];
  onSaved: () => void;
}

export function PeopleImport({ people, onSaved }: Props) {
  const [fileName, setFileName] = useState('');
  const [sheet, setSheet] = useState<SheetRows | null>(null);
  const [mapping, setMapping] = useState<ImportMapping | null>(null);
  const [problem, setProblem] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);

  const headers = sheet?.[0] ?? [];
  const plan = useMemo(
    () => (sheet && mapping ? planPeopleImport(sheet, mapping, people) : []),
    [sheet, mapping, people],
  );
  const summary = importSummary(plan);
  const toSave = summary.add + summary.change;

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setProblem('');
    setNotice('');
    setSheet(null);
    setMapping(null);
    if (!file) return;
    try {
      const rows = readSpreadsheet(file.name, new Uint8Array(await file.arrayBuffer()));
      if (rows.length < 2)
        throw new Error('That file has no people in it. The first row must be the column names.');
      setFileName(file.name);
      setSheet(rows);
      setMapping(restoreMapping(remembered(), rows[0] ?? []));
    } catch (err) {
      setProblem(err instanceof Error ? err.message : 'Could not read that file.');
    }
  }

  async function save() {
    if (!mapping) return;
    setSaving(true);
    setProblem('');
    const outcome = await savePeopleImport(plan);
    setSaving(false);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(saveableMapping(mapping, headers)));
    } catch {
      /* private browsing: the mapping is simply not remembered */
    }
    setSheet(null);
    setMapping(null);
    setNotice(`Imported ${outcome.saved} ${outcome.saved === 1 ? 'person' : 'people'}.`);
    if (outcome.failed.length > 0) {
      setProblem(
        `Could not save ${outcome.failed.map((f) => `${f.label} (row ${f.row})`).join(', ')}. Choose the file again to retry; people already saved will be skipped.`,
      );
    }
    onSaved();
  }

  return (
    <details className="import-panel">
      <summary>Import from a spreadsheet</summary>
      <p>
        Choose an Excel (.xlsx) or .csv file. The first row must be the column names. Nothing is
        saved until you check the preview and press Save.
      </p>
      <label htmlFor="import-file">Spreadsheet file</label>
      <input id="import-file" type="file" accept=".xlsx,.csv" onChange={(e) => void onFile(e)} />
      {problem && <p role="alert">{problem}</p>}
      {notice && <p role="status">{notice}</p>}

      {sheet && mapping && (
        <>
          <h2>Match columns{fileName ? ` in ${fileName}` : ''}</h2>
          <div className="history-filters">
            {IMPORT_FIELDS.map(([field, label]) => (
              <div key={field}>
                <label htmlFor={`map-${field}`}>
                  Column for {label}
                  {REQUIRED.includes(field) ? ' (required)' : ''}
                </label>
                <select
                  id={`map-${field}`}
                  value={mapping[field] ?? ''}
                  onChange={(e) =>
                    setMapping({
                      ...mapping,
                      [field]: e.target.value === '' ? null : Number(e.target.value),
                    })
                  }
                >
                  <option value="">Not in the file</option>
                  {headers.map((h, i) => (
                    <option key={i} value={i}>
                      {h || `Column ${i + 1}`}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <h2>Preview</h2>
          <p role="status">
            {summary.add} to add, {summary.change} to change, {summary.skip} unchanged or repeated,{' '}
            {summary.error} with errors. Rows with errors are not saved.
          </p>
          <table className="history-diff">
            <caption className="visually-hidden">Import preview</caption>
            <thead>
              <tr>
                <th scope="col">Row</th>
                <th scope="col">Person</th>
                <th scope="col">Result</th>
                <th scope="col">Details</th>
              </tr>
            </thead>
            <tbody>
              {plan.map((item) => (
                <tr key={`${item.row}-${item.label}`}>
                  <td>{item.row}</td>
                  <td>{item.label}</td>
                  <td>{ACTION_TEXT[item.action]}</td>
                  <td>
                    {item.message ?? (item.changes ? `Changes: ${item.changes.join(', ')}` : '')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <button type="button" disabled={toSave === 0 || saving} onClick={() => void save()}>
            {saving ? 'Saving…' : `Save ${toSave} ${toSave === 1 ? 'person' : 'people'}`}
          </button>
        </>
      )}
    </details>
  );
}
