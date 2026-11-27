import { useEffect, useRef } from 'react';

// Stacked overlays (drawer, dialogs, palette, canvas, inline editors): Esc goes to the topmost one only.
const stack: { current: () => void }[] = [];

function onKeyDown(e: KeyboardEvent) {
  if (e.key !== 'Escape' || stack.length === 0) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  stack[stack.length - 1].current();
}

/** True while any overlay is open (page-level shortcuts should stay quiet). */
export const hasOpenLayer = () => stack.length > 0;

/** Registers an Esc handler for as long as the component is mounted (and `active`). */
export function useEscapeLayer(onEscape: () => void, active = true) {
  const ref = useRef(onEscape);
  ref.current = onEscape;
  useEffect(() => {
    if (!active) return;
    if (stack.length === 0) window.addEventListener('keydown', onKeyDown, true);
    stack.push(ref);
    return () => {
      stack.splice(stack.lastIndexOf(ref), 1);
      if (stack.length === 0) window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [active]);
}
