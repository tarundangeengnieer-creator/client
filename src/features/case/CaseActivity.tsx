import { useEffect, useState } from 'react';
import { apiClient } from '../../api/client.ts';
import { mapGraph, mapRelatedCases, mapTimeline } from '../../api/dto-mappers.ts';
import { ENDPOINTS } from '../../api/endpoints.ts';
import { uiStore } from '../../stores/ui-store.ts';

export type ActivityPanel = 'Timeline' | 'Graph' | 'Related cases';

export function CaseActivity({ caseId, panel }: { caseId: string; panel: ActivityPanel }) {
  const [result, setResult] = useState<{ data?: unknown; error?: string }>();
  const endpoint = panel === 'Timeline' ? ENDPOINTS.INVESTIGATION_TIMELINE :
    panel === 'Graph' ? ENDPOINTS.INVESTIGATION_GRAPH : ENDPOINTS.INVESTIGATION_RELATED;

  useEffect(() => {
    const abort = new AbortController();
    apiClient.get<unknown>(endpoint(caseId), { signal: abort.signal }).then((data) => {
      if (!abort.signal.aborted) setResult({ data });
    }).catch((error: unknown) => {
      if (!abort.signal.aborted) setResult({ error: error instanceof Error ? error.message : 'This case section could not be loaded.' });
    });
    return () => abort.abort();
  }, [caseId, endpoint]);

  if (!result) return <p role="status">Loading {panel.toLowerCase()}…</p>;
  if (result.error) return <p role="alert">{result.error}</p>;
  if (panel === 'Timeline') {
    const events = mapTimeline(result.data);
    return events.length ? (
      <ol className="divide-y divide-slate-200 dark:divide-slate-800">
        {events.map((event) => <li key={event.event_id} className="space-y-1 py-3">
          <p className="break-words font-medium">{event.summary}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{new Date(event.timestamp).toLocaleString()} · {event.source_ref}</p>
          {event.evidence_hash && <p className="break-all font-mono text-xs">{event.evidence_hash}</p>}
        </li>)}
      </ol>
    ) : <p>No investigation events have been recorded for this case.</p>;
  }
  if (panel === 'Related cases') {
    const cases = mapRelatedCases(result.data);
    return cases.length ? (
      <ul className="divide-y divide-slate-200 dark:divide-slate-800">
        {cases.map((item) => <li key={item.case_id} className="space-y-1 py-3">
          <button type="button" className="break-all text-left font-medium text-sky-600 underline dark:text-sky-300"
            onClick={() => uiStore.navigate(`/case/${encodeURIComponent(item.case_id)}`)}>{item.case_id}</button>
          <p className="break-all text-sm">Shared indicators {item.shared_iocs.join(', ')}</p>
        </li>)}
      </ul>
    ) : <p>No related cases share the recorded indicators.</p>;
  }

  const { nodes, edges } = mapGraph(result.data);
  if (!edges.length) return <p>No entity relationships were recorded for this case.</p>;
  const all = new Map(nodes.map((node) => [node.id, node]));
  const visible = nodes.slice(0, 16);
  const countByDepth = new Map<number, number>();
  const positions = new Map(visible.map((node) => {
    const row = countByDepth.get(node.depth) ?? 0;
    countByDepth.set(node.depth, row + 1);
    return [node.id, { x: 130 + node.depth * 255, y: 40 + row * 45 }];
  }));
  const points = [...positions.values()];
  return <>
    <div className="overflow-auto rounded-lg bg-[#0b1526] text-slate-100">
      <svg role="img" aria-label="Relationships between observed case entities" className="max-h-96 min-w-[24rem] w-full" viewBox={`0 0 ${Math.max(...points.map(({ x }) => x)) + 125} ${Math.max(...points.map(({ y }) => y)) + 40}`}>
        {edges.map((edge) => {
          const from = positions.get(edge.source);
          const to = positions.get(edge.target);
          return from && to ? <line key={edge.id} x1={from.x} x2={to.x} y1={from.y} y2={to.y} stroke="#6682a6" /> : null;
        })}
        {visible.map((node) => {
          const { x, y } = positions.get(node.id)!;
          return <g key={node.id} transform={`translate(${x},${y})`}>
            <title>{node.value || node.label}</title><rect x={-112} y={-16} width={224} height={32} rx={6} fill="#183251" stroke="#4e7196" />
            <text textAnchor="middle" dy="0.35em" fill="currentColor" fontSize={12}>{node.label.slice(0, 31)}</text>
          </g>;
        })}
      </svg>
    </div>
    <details className="mt-3"><summary className="cursor-pointer">View all {edges.length} relationships</summary>
      <ul className="space-y-2 pt-3 text-sm">{edges.map((edge) => <li key={edge.id} className="break-all">
        {all.get(edge.source)?.label || edge.source} → {edge.label || edge.relationship_type} → {all.get(edge.target)?.label || edge.target}
      </li>)}</ul>
    </details>
  </>;
}
