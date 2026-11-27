import { useCallback, useEffect, useRef, useState, lazy, Suspense } from 'react';
import { Loader2, X, Check } from 'lucide-react';
import '@excalidraw/excalidraw/index.css';
import { useTheme } from '@/theme';
import { useEscapeLayer } from '@/lib/layers';

// Excalidraw is large and only needed when the canvas opens
const Excalidraw = lazy(() => import('@excalidraw/excalidraw').then((mod) => ({ default: mod.Excalidraw })));

const spinner = (
  <div className="flex h-full items-center justify-center">
    <Loader2 className="w-6 h-6 animate-spin text-ink-3" />
  </div>
);

/** Full-screen whiteboard for dry-running a problem. Saves 2s after the last change. */
export default function DryRunCanvas({ problemId, title, onClose }: { problemId: number; title: string; onClose: () => void }) {
  const theme = useTheme();
  const [initialData, setInitialData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let isMounted = true;
    fetch(`/api/problems/${problemId}/drawing`)
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((json) => isMounted && setInitialData(json?.data || { elements: [], appState: {} }))
      // Never open an empty canvas over a drawing we failed to load: autosave would overwrite it
      .catch(() => isMounted && setLoadFailed(true))
      .finally(() => isMounted && setLoading(false));
    return () => {
      isMounted = false;
    };
  }, [problemId]);

  useEscapeLayer(onClose);

  const handleChange = useCallback((elements: readonly any[], appState: any) => {
    setSaveStatus('saving');
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/problems/${problemId}/drawing`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            canvas_data: {
              elements,
              // Only the bits worth restoring; the full appState has cyclic/transient data
              appState: {
                viewBackgroundColor: appState.viewBackgroundColor,
                currentItemStrokeColor: appState.currentItemStrokeColor,
                currentItemBackgroundColor: appState.currentItemBackgroundColor,
              },
            },
          }),
        });
        setSaveStatus(res.ok ? 'saved' : 'failed');
      } catch {
        setSaveStatus('failed');
      }
    }, 2000);
  }, [problemId]);

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-sheet" role="dialog" aria-modal="true" aria-label={`Dry run: ${title}`}>
      <div className="flex items-center gap-3 h-14 px-4 border-b border-line shrink-0">
        <h2 className="flex-1 min-w-0 truncate text-[15px] font-semibold">
          Dry run: <span className="font-normal">{title}</span>
        </h2>
        <span className="text-xs text-ink-2 inline-flex items-center gap-1.5" aria-live="polite">
          {saveStatus === 'saving' && <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving</>}
          {saveStatus === 'saved' && <><Check className="w-3.5 h-3.5 text-green" /> Saved</>}
          {saveStatus === 'failed' && <span className="text-red">Couldn’t save. Keep drawing and it will retry.</span>}
        </span>
        <button className="icon-btn" onClick={onClose} aria-label="Close canvas">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="relative flex-1">
        {loadFailed ? (
          <p className="h-full flex items-center justify-center p-8 text-center text-sm text-ink-2">Couldn’t load your drawing. Close the canvas and try again; nothing was changed.</p>
        ) : loading ? spinner : (
          <Suspense fallback={spinner}>
            <Excalidraw
              initialData={initialData}
              onChange={handleChange}
              theme={theme}
              UIOptions={{
                canvasActions: {
                  changeViewBackgroundColor: true,
                  clearCanvas: true,
                  loadScene: false,
                  saveToActiveFile: false,
                  toggleTheme: false,
                  saveAsImage: false,
                },
              }}
            />
          </Suspense>
        )}
      </div>
    </div>
  );
}
