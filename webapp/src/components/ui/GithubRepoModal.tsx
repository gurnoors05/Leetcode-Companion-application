import { useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import Modal from '../Modal';

interface GithubRepoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (repoName: string) => void;
}

export default function GithubRepoModal({ isOpen, onClose, onSuccess }: GithubRepoModalProps) {
  const [isNew, setIsNew] = useState(true);
  const [repoName, setRepoName] = useState('leetcode-companion-solutions');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [createdRepoName, setCreatedRepoName] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');
    try {
      const res = await fetch('/api/github/setup-repo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repoName, isNew }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Couldn’t set up the repository.');
      setCreatedRepoName(data.repo);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Modal title="Link a GitHub repository" onClose={onClose}>
      {createdRepoName ? (
        <div className="p-6 text-center space-y-4">
          <span className="mx-auto w-12 h-12 rounded-full bg-green/10 text-green inline-flex items-center justify-center">
            <Check className="w-6 h-6" />
          </span>
          <p className="text-sm">
            <span className="font-mono bg-sheet-2 px-1.5 py-0.5 rounded">{createdRepoName}</span> is {isNew ? 'created' : 'linked'}.
            Pushes go there from now on.
          </p>
          <button
            className="btn-primary w-full"
            onClick={() => {
              const name = createdRepoName;
              setCreatedRepoName('');
              onSuccess(name);
            }}
          >
            Done
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-sm text-ink-2">Solutions you push are saved to one repository, organized into folders by pattern.</p>
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-sheet-2 border border-line" role="radiogroup" aria-label="Repository">
            {[true, false].map((v) => (
              <button
                key={String(v)}
                type="button"
                role="radio"
                aria-checked={isNew === v}
                onClick={() => setIsNew(v)}
                className={`h-8 rounded-md text-sm font-medium transition-colors ${isNew === v ? 'bg-sheet shadow-sm text-ink' : 'text-ink-2 hover:text-ink'}`}
              >
                {v ? 'Create a new repo' : 'Use an existing repo'}
              </button>
            ))}
          </div>
          <div>
            <label className="field-label" htmlFor="repo-name">{isNew ? 'Repository name' : 'Repository (owner/name)'}</label>
            <input
              id="repo-name"
              className="input font-mono"
              value={repoName}
              onChange={(e) => setRepoName(e.target.value)}
              placeholder={isNew ? 'leetcode-companion-solutions' : 'octocat/my-solutions'}
              required
            />
          </div>
          {error && <p className="text-sm text-red" role="alert">{error}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={isLoading}>
              {isLoading && <Loader2 className="w-4 h-4 animate-spin" />} {isNew ? 'Create repository' : 'Link repository'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
