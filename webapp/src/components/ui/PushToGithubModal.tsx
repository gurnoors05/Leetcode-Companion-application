import { useEffect, useMemo, useState } from 'react';
import { Check, ExternalLink, Loader2, FolderGit2, AlertTriangle } from 'lucide-react';
import Modal from '../Modal';
import { GithubIcon } from '../BrandIcons';
import { githubFilePath } from '../../../server/lib/githubPath';

/** One approach the user can push. */
interface SolutionOption {
  id: number;
  label: string;
  defaultFolder: string;
  defaultFileName: string;
  github_synced_url?: string | null;
}

export interface PushTarget {
  folder: string;
  fileName: string;
  commitMessage: string;
}

interface PushToGithubModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPush: (solutionId: number, target: PushTarget) => Promise<string | undefined>;
  onChangeRepo: () => void;
  /** Bumped after the repository changes, so folders are fetched again */
  repoVersion: number;
  options: SolutionOption[];
  problemTitle: string;
}

type RepoState =
  | { kind: 'loading' }
  | { kind: 'not-linked' }
  | { kind: 'no-repo' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; repo: string; folders: string[]; files: Set<string> };

export default function PushToGithubModal({ isOpen, onClose, onPush, onChangeRepo, repoVersion, options, problemTitle }: PushToGithubModalProps) {
  const [selectedId, setSelectedId] = useState<number | ''>('');
  const [folder, setFolder] = useState('');
  const [fileName, setFileName] = useState('');
  const [commitMessage, setCommitMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [pushedTo, setPushedTo] = useState('');
  const [repoState, setRepoState] = useState<RepoState>({ kind: 'loading' });

  const choose = (option?: SolutionOption) => {
    setSelectedId(option?.id ?? '');
    setFolder(option?.defaultFolder ?? '');
    setFileName(option?.defaultFileName ?? '');
  };

  // Reset when the dialog opens (options is a fresh array on every parent render)
  useEffect(() => {
    if (!isOpen) return;
    choose(options[0]);
    setCommitMessage('');
    setError('');
    setIsLoading(false);
    setPushedTo('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setRepoState({ kind: 'loading' });
    setError('');
    fetch('/api/github/folders')
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (d.code === 'NO_GITHUB') return setRepoState({ kind: 'not-linked' });
        if (d.code === 'NO_REPO') return setRepoState({ kind: 'no-repo' });
        if (!r.ok) return setRepoState({ kind: 'error', message: d.error || 'Couldn’t load your repository.' });
        setRepoState({ kind: 'ready', repo: d.repo, folders: d.folders ?? [], files: new Set(d.files ?? []) });
      })
      .catch(() => setRepoState({ kind: 'error', message: 'Couldn’t reach the server. Check your connection.' }));
  }, [isOpen, repoVersion]);

  const path = useMemo(() => {
    try {
      return { value: githubFilePath(folder, fileName), problem: '' };
    } catch (e: any) {
      return { value: '', problem: e.message as string };
    }
  }, [folder, fileName]);

  if (!isOpen) return null;

  const selected = options.find((o) => o.id === selectedId);
  const exists = repoState.kind === 'ready' && !!path.value && repoState.files.has(path.value);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedId === '') return setError('Pick the approach to push.');
    if (path.problem) return setError(path.problem);
    setIsLoading(true);
    setError('');
    try {
      setPushedTo((await onPush(selectedId, { folder, fileName, commitMessage })) ?? path.value);
    } catch (err: any) {
      setError(err.message || 'Push to GitHub failed.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Modal title="Push to GitHub" onClose={onClose} className="!max-w-xl">
      {repoState.kind === 'not-linked' ? (
        <div className="p-5 space-y-4">
          <p className="text-sm text-ink-2">
            Your account isn’t connected to GitHub yet. Connect it once, then come back to <strong className="text-ink font-medium">{problemTitle}</strong> and push.
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
            <a href="/api/auth/github" className="btn-primary"><GithubIcon /> Connect GitHub</a>
          </div>
        </div>
      ) : repoState.kind === 'no-repo' ? (
        <div className="p-5 space-y-4">
          <p className="text-sm text-ink-2">Choose the repository your solutions go into. You only do this once and can change it any time.</p>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
            <button type="button" className="btn-primary" onClick={onChangeRepo}>Choose repository</button>
          </div>
        </div>
      ) : pushedTo ? (
        <div className="p-6 text-center space-y-4">
          <span className="mx-auto w-12 h-12 rounded-full bg-green/10 text-green inline-flex items-center justify-center">
            <Check className="w-6 h-6" />
          </span>
          <p className="text-sm">Pushed to <span className="font-mono bg-sheet-2 px-1.5 py-0.5 rounded break-all">{pushedTo}</span>.</p>
          <button className="btn-secondary w-full" onClick={onClose}>Done</button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {repoState.kind === 'ready' && (
            <p className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
              <FolderGit2 className="w-4 h-4" /> Repository <span className="font-mono text-ink">{repoState.repo}</span>
              <button type="button" className="link text-sm" onClick={onChangeRepo}>Change</button>
            </p>
          )}
          {repoState.kind === 'loading' && (
            <p className="text-sm text-ink-2 inline-flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Loading your repository’s folders…</p>
          )}
          {repoState.kind === 'error' && (
            <p className="text-sm text-red">
              {repoState.message} <button type="button" className="link" onClick={onChangeRepo}>Change repository</button>
            </p>
          )}

          <div>
            <label className="field-label" htmlFor="push-approach">Approach</label>
            <select id="push-approach" className="input" value={selectedId} onChange={(e) => choose(options.find((o) => o.id === Number(e.target.value)))}>
              {options.length === 0 && <option value="">No approaches yet</option>}
              {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
            {selected?.github_synced_url && (
              <p className="mt-2 text-xs text-green inline-flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5" /> Pushed before:
                <a className="link inline-flex items-center gap-1" href={selected.github_synced_url} target="_blank" rel="noreferrer">
                  view file <ExternalLink className="w-3 h-3" />
                </a>
              </p>
            )}
          </div>

          <div>
            <label className="field-label" htmlFor="push-folder">Folder</label>
            <input
              id="push-folder"
              className="input font-mono"
              list="push-folder-options"
              value={folder}
              onChange={(e) => setFolder(e.target.value)}
              placeholder="Repository root"
              aria-describedby="push-folder-help"
            />
            <datalist id="push-folder-options">
              {repoState.kind === 'ready' && repoState.folders.map((f) => <option key={f} value={f} />)}
            </datalist>
            <p id="push-folder-help" className="mt-1 text-xs text-ink-2">
              Pick an existing folder or type a new one. Use / for subfolders, e.g. <span className="font-mono">dynamic-programming/1d</span>. Leave it empty for the root.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="field-label" htmlFor="push-file">File name</label>
              <input id="push-file" className="input font-mono" value={fileName} onChange={(e) => setFileName(e.target.value)} />
            </div>
            <div>
              <label className="field-label" htmlFor="push-message">Commit message <span className="font-normal text-ink-3">(optional)</span></label>
              <input
                id="push-message"
                className="input"
                value={commitMessage}
                onChange={(e) => setCommitMessage(e.target.value)}
                placeholder={`${exists ? 'Update' : 'Add'} ${problemTitle} solution`}
                maxLength={200}
              />
            </div>
          </div>

          <div className="rounded-lg border border-line bg-sheet-2 px-3 py-2 text-sm" aria-live="polite">
            {path.problem ? (
              <span className="text-red">{path.problem}</span>
            ) : (
              <>
                <span className="text-ink-2">Saves to </span>
                <span className="font-mono break-all">{repoState.kind === 'ready' ? `${repoState.repo}/` : ''}{path.value}</span>
                {exists && (
                  <span className="mt-1 flex items-start gap-1.5 text-amber">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> A file with this name already exists there and will be replaced. GitHub keeps the old version in its history.
                  </span>
                )}
              </>
            )}
          </div>

          {error && <p className="text-sm text-red" role="alert">{error}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={isLoading || options.length === 0 || !!path.problem || repoState.kind !== 'ready'}>
              {isLoading && <Loader2 className="w-4 h-4 animate-spin" />} {exists ? 'Replace file' : 'Push'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
