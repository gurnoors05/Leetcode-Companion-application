import { useEffect, useState } from 'react';
import {
  ExternalLink, PenTool, Trash2, Loader2, Plus, Copy, Check, Lock, Link2, Globe, Sparkles, CalendarClock, X, Users, Tags,
} from 'lucide-react';
import { DifficultyBadge, ComplexityBadge, VerdictBadge } from './Badges';
import CodeBlock from './CodeBlock';
import { GithubIcon } from './BrandIcons';
import DryRunCanvas from './DryRunCanvas';
import PushToGithubModal, { type PushTarget } from './ui/PushToGithubModal';
import GithubRepoModal from './ui/GithubRepoModal';
import { dayKey, parseDay } from '@/lib/dates';
import { useEscapeLayer } from '@/lib/layers';
import { STATUS_LABELS, solutionLabel, type Status } from '@/types';
import { defaultFileName, extensionFor, slugify } from '../../server/lib/githubPath';

/** One solution: one code labelled with one or more patterns, plus its earlier code. */
interface Approach {
  solution_id: number;
  pattern_names: string[];
  approach_notes: string | null;
  code_snippet: string | null;
  language: string | null;
  time_complexity: string | null;
  space_complexity: string | null;
  ai_reasoning: string | null;
  ai_time_complexity: string | null;
  ai_space_complexity: string | null;
  visibility: 'PRIVATE' | 'FRIENDS' | 'UNLISTED' | 'PUBLIC' | null;
  share_token: string | null;
  github_synced_url: string | null;
  versions: { code_snippet: string; language: string | null; saved_at: string }[];
}

interface Detail {
  id: number;
  title: string;
  leetcode_url: string | null;
  leetcode_number: number | null;
  difficulty: string;
  status: Status;
  topic_tags: string[] | null;
  next_review_date: string | null;
  review_reps?: number;
  is_owner: boolean;
  solutions: Approach[];
  source: 'leetcode' | 'oa';
  company: string | null;
  role: string | null;
  asked_on: string | null;
  statement: string | null;
}

interface Attempt {
  id: number;
  status_msg: string;
  mistake_category: string | null;
  code_snippet: string | null;
  language: string | null;
  created_at: string;
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

interface Props {
  problemId: number;
  /** Called after anything that changes the library (status, schedule, approaches, delete) */
  onChanged?: () => void;
  onDeleted?: () => void;
}

export default function ProblemDetails({ problemId, onChanged, onDeleted }: Props) {
  const [problem, setProblem] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempts, setAttempts] = useState<Attempt[] | null>(null);
  const [canvasOpen, setCanvasOpen] = useState(false);
  const [pushOpen, setPushOpen] = useState(false);
  const [repoSetupOpen, setRepoSetupOpen] = useState(false);
  const [repoVersion, setRepoVersion] = useState(0);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState('');

  const load = async () => {
    const res = await fetch(`/api/problems/${problemId}`);
    setProblem(res.ok ? await res.json() : null);
  };

  useEffect(() => {
    setLoading(true);
    setAttempts(null);
    load().finally(() => setLoading(false));
  }, [problemId]);

  useEffect(() => {
    if (!problem?.leetcode_number) return setAttempts([]);
    fetch(`/api/submission-attempts?leetcodeNumber=${problem.leetcode_number}`)
      .then((r) => (r.ok ? r.json() : { attempts: [] }))
      .then((d) => setAttempts(d.attempts || []))
      .catch(() => setAttempts([]));
  }, [problem?.leetcode_number]);

  if (loading) {
    return <div className="flex justify-center py-24"><Loader2 className="w-6 h-6 animate-spin text-ink-3" /></div>;
  }
  if (!problem) {
    return <p className="px-6 py-16 text-center text-sm text-ink-2">This problem doesn’t exist anymore, or isn’t yours.</p>;
  }

  const patchApproach = (solutionId: number, fields: Partial<Approach>) =>
    setProblem((p) => p && { ...p, solutions: p.solutions.map((a) => (a.solution_id === solutionId ? { ...a, ...fields } : a)) });
  const reload = async () => {
    await load();
    onChanged?.();
  };

  const setStatus = async (status: Status) => {
    const res = await fetch(`/api/problems/${problem.id}`, json('PUT', { status }));
    if (res.ok) {
      setProblem({ ...problem, status });
      onChanged?.();
    }
  };

  const setReviewDate = async (date: string | null) => {
    const res = await fetch(`/api/problems/${problem.id}/review-schedule`, json('PATCH', { date }));
    if (res.ok) {
      await load();
      onChanged?.();
    }
  };

  const deleteProblem = async () => {
    if (!window.confirm(`Delete “${problem.title}” and all its approaches? This can’t be undone.`)) return;
    const res = await fetch(`/api/problems/${problem.id}`, { method: 'DELETE' });
    if (res.ok) {
      onChanged?.();
      onDeleted?.();
    }
  };

  const removeApproach = async (a: Approach) => {
    if (!window.confirm(`Remove the ${solutionLabel(a)} approach, its code and its earlier versions?`)) return;
    const res = await fetch(`/api/problems/${problem.id}/solutions/${a.solution_id}`, { method: 'DELETE' });
    if (res.ok) await reload();
  };

  const pushToGithub = async (solutionId: number, target: PushTarget) => {
    const res = await fetch('/api/github-push', json('POST', { problemId: problem.id, solutionId, ...target }));
    const result = await res.json().catch(() => ({}));
    if (res.status === 400 && result.code === 'NO_REPO') {
      setRepoSetupOpen(true);
      throw new Error('Choose a repository first, then press Push again.');
    }
    if (!res.ok) throw new Error(result.error || 'Push to GitHub failed.');
    await load();
    return result.path as string | undefined;
  };

  const owner = problem.is_owner;

  return (
    <div className="px-5 sm:px-7 py-6 space-y-7">
      {/* Header */}
      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {problem.source === 'oa' && <span className="chip !text-blue !border-blue/30 !bg-blue/10">OA at {problem.company}</span>}
          {problem.leetcode_number && <span className="font-mono text-sm text-ink-2">#{problem.leetcode_number}</span>}
          <DifficultyBadge difficulty={problem.difficulty} />
          {(problem.topic_tags ?? []).map((t) => <span key={t} className="chip">{t}</span>)}
        </div>
        <div className="flex items-start gap-2">
          <h2 className="text-2xl font-semibold leading-snug flex-1">{problem.title}</h2>
          {problem.leetcode_url && (
            <a href={problem.leetcode_url} target="_blank" rel="noreferrer" className="btn-ghost btn-sm shrink-0" title="Open on LeetCode">
              {problem.source === 'oa' ? 'Similar on LeetCode' : 'LeetCode'} <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>

        {owner && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <label className="sr-only" htmlFor={`status-${problem.id}`}>Status</label>
            <select
              id={`status-${problem.id}`}
              className="input btn-sm !w-auto !h-8"
              value={problem.status}
              onChange={(e) => setStatus(e.target.value as Status)}
            >
              {Object.entries(STATUS_LABELS).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
            </select>
            <button className="btn-secondary btn-sm" onClick={() => setCanvasOpen(true)}>
              <PenTool className="w-3.5 h-3.5" /> Dry run
            </button>
            <button className="btn-secondary btn-sm" onClick={() => setPushOpen(true)}>
              <GithubIcon className="w-3.5 h-3.5" /> Push to GitHub
            </button>
            <button className="btn-ghost btn-sm text-red hover:text-red ml-auto" onClick={deleteProblem}>
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
          </div>
        )}
      </header>

      {problem.source === 'oa' && (
        <OaQuestion
          problem={problem}
          owner={owner}
          onSave={async (fields) => {
            const res = await fetch(`/api/problems/${problem.id}`, json('PUT', fields));
            if (!res.ok) throw new Error((await res.json().catch(() => ({}))).details?.[0]?.message || 'Couldn’t save. Try again.');
            await reload();
          }}
        />
      )}

      {/* Review schedule */}
      {owner && (
        <section className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-sheet-2 px-4 py-3">
          <CalendarClock className="w-4 h-4 text-amber" />
          <p className="flex-1 min-w-[12rem] text-sm">
            {problem.next_review_date ? (
              <>Next review <strong className="font-semibold">{formatDay(problem.next_review_date)}</strong>
                {problem.review_reps ? <span className="text-ink-2"> (reviewed {problem.review_reps} {problem.review_reps === 1 ? 'time' : 'times'})</span> : null}</>
            ) : (
              <span className="text-ink-2">Not scheduled for review.</span>
            )}
          </p>
          <label className="sr-only" htmlFor={`review-${problem.id}`}>Review date</label>
          <input
            id={`review-${problem.id}`}
            type="date"
            className="input !w-auto !h-8 text-[13px]"
            value={problem.next_review_date ? dayKey(problem.next_review_date) : ''}
            onChange={(e) => e.target.value && setReviewDate(e.target.value)}
          />
          {problem.next_review_date && (
            <button className="btn-ghost btn-sm" onClick={() => setReviewDate(null)}>Unschedule</button>
          )}
        </section>
      )}

      {/* Approaches */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="section-title">
            {problem.solutions.length === 1 ? '1 approach' : `${problem.solutions.length} approaches`}
          </h3>
          {owner && !adding && (
            <button className="btn-secondary btn-sm" onClick={() => setAdding(true)}>
              <Plus className="w-3.5 h-3.5" /> Add approach
            </button>
          )}
        </div>

        {adding && (
          <AddApproachForm
            problemId={problem.id}
            onCancel={() => setAdding(false)}
            onAdded={async (created) => {
              setAdding(false);
              setNotice(created ? '' : 'This matched an approach you already have (same code or same patterns), so that one was updated. Any code it replaced is under “Earlier code”.');
              await reload();
            }}
          />
        )}

        {notice && <p className="text-sm text-ink-2" role="status">{notice}</p>}

        {problem.solutions.length === 0 && !adding && (
          <p className="text-sm text-ink-2">No approaches yet. Add the patterns you used and your notes so you can review it later.</p>
        )}

        {problem.solutions.map((a) => (
          <ApproachCard
            key={a.solution_id}
            problemId={problem.id}
            approach={a}
            owner={owner}
            onPatched={(fields) => patchApproach(a.solution_id, fields)}
            onSaved={reload}
            onRemove={() => removeApproach(a)}
          />
        ))}
      </section>

      {/* Failed attempts */}
      {owner && attempts && attempts.length > 0 && (
        <section className="space-y-3">
          <h3 className="section-title">Failed attempts before this</h3>
          <ul className="divide-y divide-line rounded-lg border border-line">
            {attempts.map((t) => <AttemptRow key={t.id} attempt={t} />)}
          </ul>
        </section>
      )}

      {owner && <FriendsApproaches problemId={problem.id} />}

      {canvasOpen && <DryRunCanvas problemId={problem.id} title={problem.title} onClose={() => setCanvasOpen(false)} />}
      <PushToGithubModal
        isOpen={pushOpen}
        onClose={() => setPushOpen(false)}
        onPush={pushToGithub}
        onChangeRepo={() => setRepoSetupOpen(true)}
        repoVersion={repoVersion}
        problemTitle={problem.title}
        options={problem.solutions.map((p) => ({
          id: p.solution_id,
          label: solutionLabel(p),
          defaultFolder: slugify(p.pattern_names.join(' ')),
          defaultFileName: defaultFileName(problem.leetcode_number, problem.title, extensionFor(p.language, p.code_snippet ?? '')),
          github_synced_url: p.github_synced_url,
        }))}
      />
      <GithubRepoModal
        isOpen={repoSetupOpen}
        onClose={() => setRepoSetupOpen(false)}
        onSuccess={() => {
          setRepoSetupOpen(false);
          setRepoVersion((v) => v + 1);
        }}
      />
    </div>
  );
}

export function formatDay(d: string) {
  const day = dayKey(d);
  const today = dayKey(new Date());
  const tomorrow = dayKey(new Date(Date.now() + 86400000));
  if (day === today) return 'today';
  if (day === tomorrow) return 'tomorrow';
  if (day < today) return `overdue since ${parseDay(day).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
  return parseDay(day).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

const VISIBILITY = {
  PRIVATE: { label: 'Private', icon: Lock },
  FRIENDS: { label: 'Friends', icon: Users },
  UNLISTED: { label: 'Unlisted', icon: Link2 }, // anyone with the link
  PUBLIC: { label: 'Public', icon: Globe },
};

function ApproachCard({ problemId, approach: a, owner, onPatched, onSaved, onRemove }: {
  problemId: number; approach: Approach; owner: boolean; onPatched: (f: Partial<Approach>) => void; onSaved: () => Promise<void>; onRemove: () => void;
}) {
  const [editingNotes, setEditingNotes] = useState(false);
  const [editingCode, setEditingCode] = useState(false);
  const [notes, setNotes] = useState('');
  const [code, setCode] = useState({ code_snippet: '', language: '', time_complexity: '', space_complexity: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [editingTags, setEditingTags] = useState(false);

  // Esc closes an open editor (not the whole panel), asking first if there are unsaved changes
  const notesDirty = editingNotes && notes !== (a.approach_notes ?? '');
  const codeDirty = editingCode && (code.code_snippet !== (a.code_snippet ?? '') || code.language !== (a.language ?? '') ||
    code.time_complexity !== (a.time_complexity ?? '') || code.space_complexity !== (a.space_complexity ?? ''));
  useEscapeLayer(() => confirmDiscard(notesDirty) && setEditingNotes(false), editingNotes);
  useEscapeLayer(() => confirmDiscard(codeDirty) && setEditingCode(false), editingCode);

  const save = async (fields: Partial<Approach>, done: () => void) => {
    setSaving(true);
    setError('');
    try {
      const res = await fetch(`/api/problems/${problemId}/solutions/${a.solution_id}`, json('PATCH', fields));
      if (!res.ok) throw new Error();
      done();
      await onSaved(); // reload: a code change also adds to "Earlier code"
    } catch {
      setError('Couldn’t save. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  const setVisibility = async (visibility: string) => {
    const res = await fetch(`/api/problems/${problemId}/solutions/${a.solution_id}/visibility`, json('PATCH', { visibility }));
    if (res.ok) {
      const { data } = await res.json();
      onPatched({ visibility: data.visibility, share_token: data.share_token });
    }
  };

  const shareUrl = a.share_token ? `${window.location.origin}/shared/${a.share_token}` : '';
  const time = a.time_complexity || a.ai_time_complexity;
  const space = a.space_complexity || a.ai_space_complexity;
  const vis = VISIBILITY[a.visibility ?? 'PRIVATE'];

  return (
    <article className="sheet overflow-hidden">
      <div className="flex items-center gap-2 px-4 pt-3 pb-2">
        <h4 className="font-semibold mr-auto min-w-0">{solutionLabel(a)}</h4>
        {owner && !editingTags && (
          <button className="icon-btn !w-7 !h-7" onClick={() => setEditingTags(true)} aria-label="Edit patterns" title="Edit patterns">
            <Tags className="w-3.5 h-3.5" />
          </button>
        )}
        {owner && (
          <>
            <label className="relative inline-flex items-center">
              <span className="sr-only">Who can see this approach (friends: your friends here; unlisted: anyone with the link)</span>
              <vis.icon className="absolute left-2 w-3.5 h-3.5 text-ink-2 pointer-events-none" />
              <select className="input !h-7 !w-auto !pl-7 text-xs" value={a.visibility ?? 'PRIVATE'} onChange={(e) => setVisibility(e.target.value)}>
                {Object.entries(VISIBILITY).map(([v, { label }]) => <option key={v} value={v}>{label}</option>)}
              </select>
            </label>
            <button className="icon-btn !w-7 !h-7 hover:!text-red" onClick={onRemove} aria-label={`Remove ${solutionLabel(a)} approach`} title="Remove approach">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </>
        )}
      </div>
      {editingTags && (
        <PatternEditor
          initial={a.pattern_names}
          onCancel={() => setEditingTags(false)}
          onSave={async (names) => {
            const res = await fetch(`/api/problems/${problemId}/solutions/${a.solution_id}/patterns`, json('PUT', { pattern_names: names }));
            if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Couldn’t save the patterns. Try again.');
            setEditingTags(false);
            await onSaved();
          }}
        />
      )}
      <div className="flex flex-wrap gap-2 px-4 pb-3 border-b border-line">
        <ComplexityBadge label="Time" value={time} />
        <ComplexityBadge label="Space" value={space} />
        {!time && !space && <span className="text-xs text-ink-3">No complexity noted.</span>}
      </div>

      {owner && (a.visibility === 'UNLISTED' || a.visibility === 'PUBLIC') && a.share_token && (
        <div className="flex items-center gap-2 px-4 py-2 border-b border-line bg-sheet-2 text-xs">
          <Link2 className="w-3.5 h-3.5 text-ink-2 shrink-0" />
          <span className="flex-1 truncate font-mono text-ink-2">{shareUrl}</span>
          <button
            className="btn-ghost btn-sm !h-7"
            onClick={() => navigator.clipboard.writeText(shareUrl).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}
          >
            {copied ? <><Check className="w-3.5 h-3.5 text-green" /> Copied</> : <><Copy className="w-3.5 h-3.5" /> Copy link</>}
          </button>
        </div>
      )}

      <div className="p-4 space-y-4">
        {a.ai_reasoning && (
          <p className="flex gap-2.5 text-sm leading-relaxed text-ink-2">
            <Sparkles className="w-4 h-4 text-blue shrink-0 mt-0.5" aria-label="AI summary" />
            {a.ai_reasoning}
          </p>
        )}

        {/* Notes */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <h5 className="text-[13px] font-medium text-ink-2">Notes</h5>
            {owner && !editingNotes && (
              <button className="btn-ghost btn-sm !h-7" onClick={() => { setNotes(a.approach_notes ?? ''); setEditingNotes(true); }}>Edit</button>
            )}
          </div>
          {editingNotes ? (
            <div className="space-y-2">
              <textarea
                className="input min-h-[120px]"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="The key insight, the invariant, the edge cases that bit you…"
                autoFocus
              />
              <EditorActions saving={saving} onCancel={() => setEditingNotes(false)} onSave={() => save({ approach_notes: notes }, () => setEditingNotes(false))} />
            </div>
          ) : a.approach_notes ? (
            <p className="text-sm leading-relaxed whitespace-pre-wrap">{a.approach_notes}</p>
          ) : (
            <p className="text-sm text-ink-3">No notes yet.</p>
          )}
        </div>

        {/* Code */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <h5 className="text-[13px] font-medium text-ink-2">
              Code {a.language && <span className="kbd ml-1">{a.language}</span>}
            </h5>
            {owner && !editingCode && (
              <button
                className="btn-ghost btn-sm !h-7"
                onClick={() => {
                  setCode({ code_snippet: a.code_snippet ?? '', language: a.language ?? '', time_complexity: a.time_complexity ?? '', space_complexity: a.space_complexity ?? '' });
                  setEditingCode(true);
                }}
              >
                Edit
              </button>
            )}
          </div>
          {editingCode ? (
            <div className="space-y-2">
              <textarea
                className="input min-h-[200px] font-mono text-[13px]"
                value={code.code_snippet}
                onChange={(e) => setCode({ ...code, code_snippet: e.target.value })}
                spellCheck={false}
                autoFocus
              />
              <div className="grid grid-cols-3 gap-2">
                <input className="input" placeholder="Language" value={code.language} onChange={(e) => setCode({ ...code, language: e.target.value })} aria-label="Language" />
                <input className="input font-mono" placeholder="Time, e.g. O(n)" value={code.time_complexity} onChange={(e) => setCode({ ...code, time_complexity: e.target.value })} aria-label="Time complexity" />
                <input className="input font-mono" placeholder="Space, e.g. O(1)" value={code.space_complexity} onChange={(e) => setCode({ ...code, space_complexity: e.target.value })} aria-label="Space complexity" />
              </div>
              <EditorActions
                saving={saving}
                onCancel={() => setEditingCode(false)}
                onSave={() => save(
                  { code_snippet: code.code_snippet, language: code.language || null, time_complexity: code.time_complexity || null, space_complexity: code.space_complexity || null },
                  () => setEditingCode(false)
                )}
              />
            </div>
          ) : a.code_snippet ? (
            <div className="rounded-lg border border-line bg-sheet-2 overflow-hidden">
              <CodeBlock code={a.code_snippet} language={a.language} maxHeight="420px" />
            </div>
          ) : (
            <p className="text-sm text-ink-3">No code saved.</p>
          )}
          {owner && a.versions.length > 0 && (
            <details className="mt-3 group">
              <summary className="cursor-pointer text-[13px] font-medium text-ink-2 hover:text-ink select-none">
                Earlier code ({a.versions.length})
              </summary>
              <ol className="mt-2 space-y-3">
                {a.versions.map((v, i) => (
                  <li key={i}>
                    <p className="text-xs text-ink-3 mb-1">
                      Replaced {new Date(v.saved_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
                      {v.language && <span className="kbd ml-2">{v.language}</span>}
                    </p>
                    <div className="rounded-lg border border-line bg-sheet-2 overflow-hidden">
                      <CodeBlock code={v.code_snippet} language={v.language} maxHeight="260px" />
                    </div>
                  </li>
                ))}
              </ol>
            </details>
          )}
        </div>
        {error && <p className="text-sm text-red" role="alert">{error}</p>}
      </div>
    </article>
  );
}

function EditorActions({ saving, onCancel, onSave }: { saving: boolean; onCancel: () => void; onSave: () => void }) {
  return (
    <div className="flex justify-end gap-2">
      <button className="btn-ghost btn-sm" onClick={onCancel} disabled={saving}>Cancel</button>
      <button className="btn-primary btn-sm" onClick={onSave} disabled={saving}>
        {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Save
      </button>
    </div>
  );
}

function AddApproachForm({ problemId, onCancel, onAdded }: { problemId: number; onCancel: () => void; onAdded: (created: boolean) => void }) {
  const [form, setForm] = useState({ pattern_names: '', approach_notes: '', code_snippet: '', language: '', time_complexity: '', space_complexity: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });
  useEscapeLayer(() => confirmDiscard(Object.values(form).some(Boolean)) && onCancel());

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const pattern_names = splitPatterns(form.pattern_names);
    if (pattern_names.length === 0) return setError('Name at least one pattern, e.g. “Sliding window”.');
    setSaving(true);
    setError('');
    const { pattern_names: _typed, ...fields } = form;
    const res = await fetch(`/api/problems/${problemId}/solutions`, json('POST', { ...fields, pattern_names }));
    setSaving(false);
    if (res.ok) return onAdded((await res.json()).created);
    const data = await res.json().catch(() => ({}));
    setError(data.error || 'Couldn’t add the approach. Try again.');
  };

  return (
    <form onSubmit={submit} className="sheet p-4 space-y-3 animate-[pop-in_140ms_ease-out]">
      <div className="flex items-center justify-between">
        <h4 className="font-semibold">New approach</h4>
        <button type="button" className="icon-btn" onClick={onCancel} aria-label="Cancel"><X className="w-4 h-4" /></button>
      </div>
      <div>
        <label className="field-label" htmlFor="ap-pattern">Patterns <span className="font-normal text-ink-3">(separate with commas)</span></label>
        <input id="ap-pattern" className="input" value={form.pattern_names} onChange={set('pattern_names')} placeholder="e.g. Sliding Window, Hash Map" autoFocus />
      </div>
      <div>
        <label className="field-label" htmlFor="ap-notes">Notes</label>
        <textarea id="ap-notes" className="input min-h-[90px]" value={form.approach_notes} onChange={set('approach_notes')} />
      </div>
      <div>
        <label className="field-label" htmlFor="ap-code">Code</label>
        <textarea id="ap-code" className="input min-h-[140px] font-mono text-[13px]" value={form.code_snippet} onChange={set('code_snippet')} spellCheck={false} />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <input className="input" placeholder="Language" value={form.language} onChange={set('language')} aria-label="Language" />
        <input className="input font-mono" placeholder="Time, e.g. O(n)" value={form.time_complexity} onChange={set('time_complexity')} aria-label="Time complexity" />
        <input className="input font-mono" placeholder="Space, e.g. O(1)" value={form.space_complexity} onChange={set('space_complexity')} aria-label="Space complexity" />
      </div>
      {error && <p className="text-sm text-red" role="alert">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving && <Loader2 className="w-4 h-4 animate-spin" />} Add approach
        </button>
      </div>
    </form>
  );
}

function AttemptRow({ attempt: t }: { attempt: Attempt }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <VerdictBadge verdict={t.status_msg} />
        {t.mistake_category && <span className="chip">{t.mistake_category}</span>}
        <span className="text-xs text-ink-3 mr-auto">{new Date(t.created_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</span>
        {t.code_snippet && (
          <button className="btn-ghost btn-sm !h-7" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            {open ? 'Hide code' : 'Show code'}
          </button>
        )}
      </div>
      {open && t.code_snippet && (
        <div className="mt-2 rounded-lg border border-line bg-sheet-2 overflow-hidden">
          <CodeBlock code={t.code_snippet} language={t.language} maxHeight="300px" />
        </div>
      )}
    </li>
  );
}

const confirmDiscard = (dirty: boolean) => !dirty || window.confirm('Discard your unsaved changes?');

/** "Sliding Window, Hash Map" → ["Sliding Window", "Hash Map"] */
export const splitPatterns = (text: string) => [...new Set(text.split(',').map((p) => p.trim()).filter(Boolean))];

/** Chips with a remove button, plus a field to add more (Enter or comma). At least one pattern stays. */
function PatternEditor({ initial, onCancel, onSave }: { initial: string[]; onCancel: () => void; onSave: (names: string[]) => Promise<void> }) {
  const [names, setNames] = useState(initial);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const pending = splitPatterns(draft);
  const all = [...new Set([...names, ...pending])];
  useEscapeLayer(() => confirmDiscard(all.join('|') !== initial.join('|')) && onCancel());

  const commitDraft = () => {
    if (pending.length) setNames(all);
    setDraft('');
  };
  // Typing a comma adds what was typed so far
  const onDraftChange = (value: string) => {
    if (!value.endsWith(',')) return setDraft(value);
    setNames([...new Set([...names, ...splitPatterns(value)])]);
    setDraft('');
  };
  const save = async () => {
    if (all.length === 0) return setError('Keep at least one pattern.');
    setSaving(true);
    setError('');
    try {
      await onSave(all);
    } catch (e: any) {
      setError(e.message);
      setSaving(false);
    }
  };

  return (
    <div className="px-4 pb-3 space-y-2">
      <ul className="flex flex-wrap gap-1.5" aria-label="Patterns of this approach">
        {names.map((n) => (
          <li key={n} className="chip !h-7 !pr-1">
            {n}
            <button
              className="icon-btn !w-5 !h-5"
              onClick={() => setNames(names.filter((x) => x !== n))}
              aria-label={`Remove ${n}`}
              disabled={names.length === 1 && pending.length === 0}
              title={names.length === 1 && pending.length === 0 ? 'Keep at least one pattern' : `Remove ${n}`}
            >
              <X className="w-3 h-3" />
            </button>
          </li>
        ))}
      </ul>
      <input
        className="input"
        value={draft}
        onChange={(e) => onDraftChange(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), commitDraft())}
        placeholder="Add a pattern, then press Enter"
        aria-label="Add a pattern"
        autoFocus
      />
      {error && <p className="text-sm text-red" role="alert">{error}</p>}
      <EditorActions saving={saving} onCancel={onCancel} onSave={save} />
    </div>
  );
}

interface FriendSolution {
  friend_name: string;
  friend_id: number;
  solution_id: number;
  pattern_names: string[];
  approach_notes: string | null;
  code_snippet: string | null;
  language: string | null;
  time_complexity: string | null;
  space_complexity: string | null;
}

/** How friends solved the same problem (only what they shared with friends or publicly). */
function FriendsApproaches({ problemId }: { problemId: number }) {
  const [solutions, setSolutions] = useState<FriendSolution[] | null>(null);
  useEffect(() => {
    fetch(`/api/problems/${problemId}/friends`)
      .then((r) => (r.ok ? r.json() : { solutions: [] }))
      .then((d) => setSolutions(d.solutions ?? []))
      .catch(() => setSolutions([]));
  }, [problemId]);
  if (!solutions || solutions.length === 0) return null;

  return (
    <section className="space-y-3">
      <h3 className="section-title flex items-center gap-2"><Users className="w-4 h-4 text-ink-2" /> Friends’ approaches</h3>
      <ul className="space-y-2">
        {solutions.map((f) => (
          <li key={f.solution_id} className="rounded-lg border border-line">
            <details>
              <summary className="cursor-pointer list-none flex flex-wrap items-center gap-2 px-4 py-3">
                <span className="font-medium">{f.friend_name}</span>
                <span className="text-sm text-ink-2 mr-auto">{solutionLabel(f)}</span>
                <ComplexityBadge label="Time" value={f.time_complexity} />
                <ComplexityBadge label="Space" value={f.space_complexity} />
              </summary>
              <div className="px-4 pb-4 space-y-3">
                {f.approach_notes && <p className="text-sm leading-relaxed whitespace-pre-wrap">{f.approach_notes}</p>}
                {f.code_snippet ? (
                  <div className="rounded-lg border border-line bg-sheet-2 overflow-hidden">
                    <CodeBlock code={f.code_snippet} language={f.language} maxHeight="320px" />
                  </div>
                ) : <p className="text-sm text-ink-3">No code shared.</p>}
              </div>
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The OA question as asked: company, role, date and the question text. Editable by its owner. */
function OaQuestion({ problem, owner, onSave }: {
  problem: Pick<Detail, 'company' | 'role' | 'asked_on' | 'statement'>;
  owner: boolean;
  onSave: (fields: { company: string; role: string | null; asked_on: string | null; statement: string | null }) => Promise<void>;
}) {
  const initial = { company: problem.company ?? '', role: problem.role ?? '', asked_on: problem.asked_on ?? '', statement: problem.statement ?? '' };
  const [form, setForm] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEscapeLayer(() => confirmDiscard(JSON.stringify(form) !== JSON.stringify(initial)) && setEditing(false), editing);
  const set = (k: keyof typeof initial) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });

  const save = async () => {
    if (!form.company.trim()) return setError('Enter the company.');
    setSaving(true);
    setError('');
    try {
      await onSave({ company: form.company.trim(), role: form.role.trim() || null, asked_on: form.asked_on || null, statement: form.statement.trim() || null });
      setEditing(false);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const when = [problem.role, problem.asked_on && parseDay(problem.asked_on).toLocaleDateString(undefined, { dateStyle: 'medium' })].filter(Boolean).join(', ');
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="section-title">Question</h3>
        {owner && !editing && (
          <button className="btn-ghost btn-sm !h-7" onClick={() => { setForm(initial); setEditing(true); }}>Edit</button>
        )}
      </div>
      {editing ? (
        <div className="space-y-3 rounded-lg border border-line p-4">
          <div className="grid sm:grid-cols-3 gap-2">
            <input className="input" value={form.company} onChange={set('company')} placeholder="Company" aria-label="Company" maxLength={100} />
            <input className="input" value={form.role} onChange={set('role')} placeholder="Role or round" aria-label="Role or round" maxLength={100} />
            <input type="date" className="input" value={form.asked_on} onChange={set('asked_on')} aria-label="Date of the OA" />
          </div>
          <textarea className="input min-h-[140px]" value={form.statement} onChange={set('statement')} placeholder="The question as you remember it" aria-label="The question" />
          {error && <p className="text-sm text-red" role="alert">{error}</p>}
          <EditorActions saving={saving} onCancel={() => setEditing(false)} onSave={save} />
        </div>
      ) : (
        <div className="rounded-lg border border-line bg-sheet-2 px-4 py-3 space-y-2">
          <p className="text-sm text-ink-2">
            Asked by <strong className="font-semibold text-ink">{problem.company}</strong>{when && <> ({when})</>}
          </p>
          {problem.statement
            ? <p className="text-sm leading-relaxed whitespace-pre-wrap">{problem.statement}</p>
            : <p className="text-sm text-ink-3">The question text isn’t written down yet.</p>}
        </div>
      )}
    </section>
  );
}
