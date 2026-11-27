import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import Modal from './Modal';
import { useLibrary } from '@/library';
import { STATUS_LABELS } from '@/types';
import { splitPatterns } from './ProblemDetails';

const EMPTY = {
  title: '', leetcode_url: '', leetcode_number: '', difficulty: 'medium', status: 'solved', topic_tags: '',
  company: '', role: '', asked_on: '', statement: '',
  pattern_name: '', approach_notes: '', code_snippet: '', language: '', time_complexity: '', space_complexity: '',
};

/**
 * Add a problem by hand (the extension does this automatically when you solve one on leetcode.com),
 * or, with `oa`, a question you got in an online assessment: company, the question, and your explanation.
 */
export default function AddProblemModal({ onClose, oa = false }: { onClose: () => void; oa?: boolean }) {
  const { data, reload, openProblem } = useLibrary();
  const [form, setForm] = useState(EMPTY);
  const [duplicateId, setDuplicateId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm({ ...form, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = form.title.trim();
    if (!title) return setError(oa ? 'Give the question a short title.' : 'Enter the problem title.');
    if (oa && !form.company.trim()) return setError('Enter the company whose OA this was.');
    // An approach is saved under its patterns; without one, the explanation and code would be lost
    if (!splitPatterns(form.pattern_name).length && (form.approach_notes.trim() || form.code_snippet.trim())) {
      return setError('Add at least one pattern so your explanation and code are saved, e.g. “Greedy”.');
    }
    // Saving an existing title would overwrite that problem (the API upserts by title), so send them to it instead
    const existing = data?.problems.find((p) => p.title.trim().toLowerCase() === title.toLowerCase());
    if (existing) {
      setDuplicateId(existing.id);
      return setError(`“${existing.title}” is already in your library. Open it and use “Add approach” to add another solution, or pick another title.`);
    }
    setDuplicateId(null);
    let url: string | null = form.leetcode_url.trim() || null;
    if (!url && !oa) url = `https://leetcode.com/problems/${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}/`;
    setSaving(true);
    setError('');
    const body = {
      title,
      leetcode_url: url,
      leetcode_number: form.leetcode_number ? Number(form.leetcode_number) : null,
      difficulty: form.difficulty,
      status: form.status,
      date_solved: form.status === 'solved' ? new Date().toISOString() : null,
      topic_tags: form.topic_tags.split(',').map((t) => t.trim()).filter(Boolean),
      ...(oa && {
        source: 'oa',
        company: form.company.trim(),
        role: form.role.trim() || null,
        asked_on: form.asked_on || null,
        statement: form.statement.trim() || null,
      }),
      patterns: splitPatterns(form.pattern_name).length
        ? [{
            pattern_names: splitPatterns(form.pattern_name),
            approach_notes: form.approach_notes || null,
            code_snippet: form.code_snippet || null,
            language: form.language || null,
            time_complexity: form.time_complexity || null,
            space_complexity: form.space_complexity || null,
          }]
        : [],
    };
    const res = await fetch('/api/problems', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!res.ok) {
      setSaving(false);
      const data = await res.json().catch(() => ({}));
      const detail = data.details?.[0];
      return setError(detail ? `${detail.path.replace('_', ' ')}: ${detail.message}` : 'Couldn’t save it. Try again.');
    }
    const { id } = await res.json();
    await reload();
    onClose();
    if (id) openProblem(id);
  };

  return (
    <Modal
      title={oa ? 'Add an OA question' : 'Add a problem'}
      onClose={onClose}
      className="!max-w-2xl"
      canClose={() => JSON.stringify(form) === JSON.stringify(EMPTY) || window.confirm('Discard what you typed?')}
    >
      <form onSubmit={submit} className="p-5 space-y-5">
        {oa ? (
          <>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="field-label" htmlFor="np-company">Company</label>
                <input id="np-company" className="input" value={form.company} onChange={set('company')} placeholder="e.g. Amazon" maxLength={100} autoFocus />
              </div>
              <div>
                <label className="field-label" htmlFor="np-role">Role or round <span className="text-ink-3 font-normal">(optional)</span></label>
                <input id="np-role" className="input" value={form.role} onChange={set('role')} placeholder="SDE intern, OA round 1" maxLength={100} />
              </div>
            </div>
            <div className="grid sm:grid-cols-[1fr_11rem] gap-3">
              <div>
                <label className="field-label" htmlFor="np-title">Question title</label>
                <input id="np-title" className="input" value={form.title} onChange={set('title')} placeholder="Minimum cost to connect warehouses" />
              </div>
              <div>
                <label className="field-label" htmlFor="np-date">Date of the OA <span className="text-ink-3 font-normal">(optional)</span></label>
                <input id="np-date" type="date" className="input" value={form.asked_on} onChange={set('asked_on')} />
              </div>
            </div>
            <div>
              <label className="field-label" htmlFor="np-statement">The question</label>
              <textarea
                id="np-statement"
                className="input min-h-[140px]"
                value={form.statement}
                onChange={set('statement')}
                placeholder="Write it as you remember it: input, output, constraints and the examples you saw."
              />
            </div>
            <div>
              <label className="field-label" htmlFor="np-url">Similar LeetCode problem <span className="text-ink-3 font-normal">(optional link)</span></label>
              <input id="np-url" className="input" value={form.leetcode_url} onChange={set('leetcode_url')} placeholder="https://leetcode.com/problems/…" />
            </div>
          </>
        ) : (
          <>
            <div className="grid sm:grid-cols-[1fr_7rem] gap-3">
              <div>
                <label className="field-label" htmlFor="np-title">Title</label>
                <input id="np-title" className="input" value={form.title} onChange={set('title')} placeholder="Trapping Rain Water" autoFocus />
              </div>
              <div>
                <label className="field-label" htmlFor="np-number">Number</label>
                <input id="np-number" className="input font-mono" inputMode="numeric" value={form.leetcode_number} onChange={set('leetcode_number')} placeholder="42" />
              </div>
            </div>
            <div>
              <label className="field-label" htmlFor="np-url">LeetCode link <span className="text-ink-3 font-normal">(optional)</span></label>
              <input id="np-url" className="input" value={form.leetcode_url} onChange={set('leetcode_url')} placeholder="https://leetcode.com/problems/trapping-rain-water/" />
            </div>
          </>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div>
            <label className="field-label" htmlFor="np-diff">Difficulty</label>
            <select id="np-diff" className="input" value={form.difficulty} onChange={set('difficulty')}>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="np-status">Status</label>
            <select id="np-status" className="input" value={form.status} onChange={set('status')}>
              {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className="field-label" htmlFor="np-topics">Topics</label>
            <input id="np-topics" className="input" value={form.topic_tags} onChange={set('topic_tags')} placeholder="Array, Two Pointers" />
          </div>
        </div>

        <fieldset className="space-y-3 border-t border-line pt-4">
          <legend className="text-sm font-semibold pr-2">
            {oa ? 'Your solution' : 'Your approach'} <span className="text-ink-3 font-normal">(optional)</span>
          </legend>
          <div>
            <label className="field-label" htmlFor="np-pattern">Patterns <span className="font-normal text-ink-3">(separate with commas)</span></label>
            <input id="np-pattern" className="input" value={form.pattern_name} onChange={set('pattern_name')} placeholder="Two Pointers, Greedy" />
          </div>
          <div>
            <label className="field-label" htmlFor="np-notes">{oa ? 'Explanation' : 'Notes'}</label>
            <textarea
              id="np-notes"
              className="input min-h-[80px]"
              value={form.approach_notes}
              onChange={set('approach_notes')}
              placeholder={oa ? 'How to solve it, and what tripped you up in the OA' : 'The insight that made it click'}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="np-code">Code</label>
            <textarea id="np-code" className="input min-h-[120px] font-mono text-[13px]" value={form.code_snippet} onChange={set('code_snippet')} spellCheck={false} />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <input className="input" placeholder="Language" value={form.language} onChange={set('language')} aria-label="Language" />
            <input className="input font-mono" placeholder="Time, e.g. O(n)" value={form.time_complexity} onChange={set('time_complexity')} aria-label="Time complexity" />
            <input className="input font-mono" placeholder="Space, e.g. O(1)" value={form.space_complexity} onChange={set('space_complexity')} aria-label="Space complexity" />
          </div>
          {oa && <p className="text-xs text-ink-2">Add at least one pattern to save your explanation and code. To share it with friends, set the approach to Friends afterwards.</p>}
        </fieldset>

        {error && (
          <p className="text-sm text-red" role="alert">
            {error}{' '}
            {duplicateId !== null && (
              <button type="button" className="link font-medium" onClick={() => { onClose(); openProblem(duplicateId); }}>Open it</button>
            )}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving && <Loader2 className="w-4 h-4 animate-spin" />} {oa ? 'Save question' : 'Save problem'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
