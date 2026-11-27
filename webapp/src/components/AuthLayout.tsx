import type { ReactNode } from 'react';
import { Logo } from './Sidebar';

/** A two-pointers dry run, drawn like marker on a whiteboard. The one illustration in the app. */
function WhiteboardSketch() {
  const values = [0, 1, 0, 2, 1, 0, 1, 3, 2, 1];
  return (
    <svg viewBox="0 0 440 210" className="w-full max-w-md" role="img" aria-label="Sketch of a two-pointer dry run on an array">
      <g fontFamily='"IBM Plex Mono", monospace' fontSize="15" textAnchor="middle">
        {values.map((v, i) => (
          <g key={i}>
            <rect x={20 + i * 40} y={70} width={36} height={36} rx={4} fill="none" className="stroke-ink" strokeWidth="2" />
            <text x={38 + i * 40} y={93} className="fill-ink">{v}</text>
            <text x={38 + i * 40} y={124} fontSize="10" className="fill-ink-3">{i}</text>
          </g>
        ))}
        <path d="M38 30 V62 M31 54 L38 63 L45 54" fill="none" className="stroke-blue" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <text x={38} y={22} className="fill-blue" fontWeight="600">L</text>
        <path d="M398 30 V62 M391 54 L398 63 L405 54" fill="none" className="stroke-red" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <text x={398} y={22} className="fill-red" fontWeight="600">R</text>
        <path d="M60 150 Q 218 182 376 150" fill="none" className="stroke-green" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="1 7" />
        <text x={218} y={198} fontSize="13" className="fill-green">move the shorter side inward</text>
      </g>
    </svg>
  );
}

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh grid lg:grid-cols-[1.1fr_1fr]">
      <aside className="hidden lg:flex flex-col justify-between p-12 board-dots border-r border-line">
        <div className="flex items-center gap-2.5">
          <Logo />
          <span className="text-[15px] font-semibold">LeetCode Companion</span>
        </div>
        <div className="space-y-10">
          <WhiteboardSketch />
          <div className="max-w-md space-y-4">
            <p className="text-3xl font-semibold leading-tight tracking-[-0.01em]">Remember every pattern you’ve solved.</p>
            <ul className="space-y-2 text-ink-2">
              <li>Solutions are saved from leetcode.com as you solve them.</li>
              <li>Reviews come back on a schedule, so they stick.</li>
              <li>Failed attempts are kept, so the same bug doesn’t repeat.</li>
            </ul>
          </div>
        </div>
        <p className="text-xs text-ink-3">Built by Gurnoor Singh</p>
      </aside>
      <main className="flex items-center justify-center p-6 sm:p-10 bg-sheet">
        <div className="w-full max-w-sm">
          <div className="flex items-center gap-2.5 mb-10 lg:hidden">
            <Logo />
            <span className="text-[15px] font-semibold">LeetCode Companion</span>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
