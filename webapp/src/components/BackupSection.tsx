import { useRef, useState } from 'react';
import { Download, Upload, Loader2 } from 'lucide-react';
import { useLibrary, dayKey } from '@/library';
import { toBackup, parseBackup } from '@/lib/backup';
import { download } from '@/lib/export';

const jsonInit = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

/** Download the library as one file, or add the problems from such a file (e.g. moving between local and hosted). */
export default function BackupSection() {
  const { data, reload } = useLibrary();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const restore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // picking the same file again should run again
    if (!file) return;
    setBusy(true);
    setResult(null);
    try {
      const { toAdd, skipped } = parseBackup(await file.text(), data?.problems.map((p) => p.title) ?? []);
      const failed: string[] = [];
      for (const item of toAdd) {
        const res = await fetch('/api/problems', jsonInit('POST', item.body));
        if (!res.ok) {
          failed.push(String(item.body.title));
          continue;
        }
        const { id } = await res.json();
        if (id && item.next_review_date) await fetch(`/api/problems/${id}/review-schedule`, jsonInit('PATCH', { date: item.next_review_date }));
      }
      await reload();
      const added = toAdd.length - failed.length;
      const parts = [`Added ${added} ${added === 1 ? 'problem' : 'problems'}.`];
      if (skipped.length) parts.push(`Skipped ${skipped.length} already in your library.`);
      if (failed.length) parts.push(`Couldn’t add ${failed.join(', ')}: the file has invalid data for ${failed.length === 1 ? 'it' : 'them'}.`);
      setResult({ ok: failed.length === 0, text: parts.join(' ') });
    } catch (err: any) {
      setResult({ ok: false, text: err.message || 'Couldn’t read that file.' });
    } finally {
      setBusy(false);
    }
  };

  const count = data?.problems.length ?? 0;
  return (
    <section className="sheet p-5 sm:p-6 space-y-4">
      <div>
        <h2 className="section-title">Backup</h2>
        <p className="text-sm text-ink-2 mt-1 max-w-xl">
          Save your problems, approaches and review dates as one file, or add problems from a backup. Problems already in your library are
          skipped, never overwritten. Mistakes and review history aren’t included.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          className="btn-secondary"
          disabled={!count}
          onClick={() => data && download(`leetcode-companion-backup-${dayKey(new Date())}.json`, toBackup(data.problems), 'application/json')}
        >
          <Download className="w-4 h-4" /> Download backup
        </button>
        <button className="btn-secondary" disabled={busy || !data} onClick={() => fileRef.current?.click()}>
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />} Restore from a file
        </button>
        <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={restore} aria-hidden="true" tabIndex={-1} />
      </div>
      {result && <p className={`text-sm ${result.ok ? 'text-green' : 'text-red'}`} role="status">{result.text}</p>}
    </section>
  );
}
