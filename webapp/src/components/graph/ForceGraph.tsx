import { useRef, useEffect, useState, useMemo } from 'react';
import ForceGraph2D, { type ForceGraphMethods } from 'react-force-graph-2d';
import { forceX, forceY } from 'd3-force';
import { useTheme } from '@/theme';

interface ForceGraphProps {
  graphData: { nodes: any[]; links: any[] };
  onNodeClick: (node: any) => void;
  focusedNodeId?: string | null;
}

const idOf = (end: any) => (typeof end === 'object' ? end.id : end);

/** Reads the theme tokens from CSS so the canvas matches light/dark. */
function useTokens() {
  const theme = useTheme();
  return useMemo(() => {
    const css = getComputedStyle(document.documentElement);
    const c = (name: string, a = 1) => `rgb(${css.getPropertyValue(`--${name}`).trim()} / ${a})`;
    return { c, theme };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme]);
}

export default function ForceGraph({ graphData, onNodeClick, focusedNodeId }: ForceGraphProps) {
  const fgRef = useRef<ForceGraphMethods>();
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [hoverNode, setHoverNode] = useState<any | null>(null);
  const { c } = useTokens();

  const neighbors = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const l of graphData.links) {
      const s = idOf(l.source), t = idOf(l.target);
      if (!map.has(s)) map.set(s, new Set());
      if (!map.has(t)) map.set(t, new Set());
      map.get(s)!.add(t);
      map.get(t)!.add(s);
    }
    return map;
  }, [graphData.links]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ width: el.clientWidth, height: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Gentle pull to the middle so unconnected pattern clusters don't drift to the edges
  useEffect(() => {
    const fg = fgRef.current;
    if (!fg) return;
    fg.d3Force('x', forceX(0).strength(0.07));
    fg.d3Force('y', forceY(0).strength(0.07));
    fg.d3Force('charge')?.strength(-70);
    fg.d3ReheatSimulation();
  }, [graphData]);

  useEffect(() => {
    const node = focusedNodeId && graphData.nodes.find((n) => n.id === focusedNodeId);
    if (node && node.x !== undefined && fgRef.current) {
      fgRef.current.centerAt(node.x, node.y, 800);
      fgRef.current.zoom(3, 800);
    }
  }, [focusedNodeId, graphData]);

  const fill = (node: any) =>
    node.type === 'pattern' ? c('blue') : node.difficulty === 'hard' ? c('red') : node.difficulty === 'medium' ? c('amber') : c('green');

  const renderNode = (node: any, ctx: CanvasRenderingContext2D, scale: number) => {
    const isPattern = node.type === 'pattern';
    const r = isPattern ? 6 : 3.5;
    const active = !hoverNode || node.id === hoverNode.id || neighbors.get(hoverNode.id)?.has(node.id);
    ctx.globalAlpha = active ? 1 : 0.18;

    ctx.beginPath();
    ctx.arc(node.x, node.y, r, 0, 2 * Math.PI);
    ctx.fillStyle = fill(node);
    ctx.fill();
    ctx.lineWidth = 1.5 / scale;
    ctx.strokeStyle = c('sheet'); // surface ring separates overlapping marks
    ctx.stroke();

    if (isPattern || scale > 1.4 || (hoverNode && active)) {
      const fontSize = (isPattern ? 13 : 11) / scale;
      ctx.font = `${isPattern ? 600 : 400} ${fontSize}px "IBM Plex Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = isPattern ? c('ink') : c('ink-2');
      ctx.fillText(isPattern ? node.name : node.title, node.x, node.y + r + 3 / scale);
    }
    ctx.globalAlpha = 1;
  };

  const touches = (l: any) => hoverNode && (idOf(l.source) === hoverNode.id || idOf(l.target) === hoverNode.id);

  return (
    <div ref={containerRef} className="absolute inset-0">
      <ForceGraph2D
        ref={fgRef}
        width={size.width}
        height={size.height}
        graphData={graphData}
        backgroundColor="rgba(0,0,0,0)"
        nodeCanvasObject={renderNode}
        nodePointerAreaPaint={(node: any, color, ctx) => {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(node.x, node.y, node.type === 'pattern' ? 10 : 7, 0, 2 * Math.PI); // bigger hit target than the mark
          ctx.fill();
        }}
        linkColor={(l: any) => (!hoverNode ? c('ink-3', 0.45) : touches(l) ? c('blue') : c('ink-3', 0.1))}
        linkWidth={(l: any) => (touches(l) ? 2 : 1)}
        onNodeClick={onNodeClick}
        onNodeHover={(node) => setHoverNode(node || null)}
        nodeLabel={(n: any) => (n.type === 'pattern' ? `${n.name} — click to see its problems` : `${n.title} (${n.difficulty})`)}
        d3VelocityDecay={0.25}
        cooldownTicks={120}
        onEngineStop={() => !focusedNodeId && fgRef.current?.zoomToFit(400, 60)}
      />
    </div>
  );
}
