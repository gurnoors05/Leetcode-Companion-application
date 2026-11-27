import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useEscapeLayer } from '@/lib/layers';

interface ModalProps {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  /** 'center' dialog, or 'drawer' sliding in from the right */
  variant?: 'center' | 'drawer';
  className?: string;
  /** Extra controls shown next to the close button */
  actions?: ReactNode;
  /** Return false to keep the dialog open (e.g. after asking about unsaved input) */
  canClose?: () => boolean;
}

// Accessible dialog: Esc (topmost dialog only) and the backdrop close it; focus moves in on open and back on close.
export default function Modal({ title, onClose, children, variant = 'center', className = '', actions, canClose }: ModalProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const requestClose = () => (!canClose || canClose()) && onClose();
  useEscapeLayer(requestClose);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    // Don't steal focus from a field that autofocused inside the dialog
    if (!panelRef.current?.contains(document.activeElement)) panelRef.current?.focus();
    return () => previous?.focus?.();
  }, []);

  const drawer = variant === 'drawer';
  return (
    <div
      className={`fixed inset-0 z-50 flex bg-[rgb(10_16_28/0.45)] ${drawer ? 'justify-end' : 'items-start justify-center p-4 pt-[8vh]'}`}
      onMouseDown={(e) => e.target === e.currentTarget && requestClose()}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`flex flex-col bg-sheet border-line shadow-2xl outline-none ${
          drawer
            ? 'h-full w-full max-w-3xl border-l animate-[drawer-in_180ms_ease-out]'
            : 'w-full max-w-lg max-h-[84vh] rounded-xl border'
        } ${className}`}
      >
        <div className="flex items-center gap-3 px-5 h-14 border-b border-line shrink-0">
          <h2 id={titleId} className="flex-1 min-w-0 text-[15px] font-semibold truncate">
            {title}
          </h2>
          {actions}
          <button className="icon-btn" onClick={requestClose} aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
