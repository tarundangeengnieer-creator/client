import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Badge } from '../../../components/ui/Badge.tsx';
import { SeverityBadge } from '../../../components/ui/SeverityBadge.tsx';
import { MitreBadge } from '../../../components/ui/MitreBadge.tsx';
import { ProvenanceLabel } from '../../../components/ui/ProvenanceLabel.tsx';
import { Button } from '../../../components/ui/Button.tsx';
import { uiStore } from '../../../stores/ui-store.ts';
import { useAuth, authStore } from '../../../stores/auth-store.ts';
import {
  SIMULATION_SCENARIOS,
  SimulationScenarioId,
  SimGraphNode,
  AuthCheckState,
  NodeTone,
} from './showcaseSimulationData.ts';
import {
  Network,
  Clock,
  Archive,
  Radio,
  Compass,
  Mail,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Server,
  Link2,
  Cpu,
  Play,
  Pause,
  StepForward,
  RotateCcw,
  ExternalLink,
  Search,
  Crosshair,
  ArrowUpRight,
  Sparkles,
  UserCheck,
} from 'lucide-react';

type ShowcaseTab = 'graph' | 'timeline' | 'evidence' | 'intel';

const TABS: { id: ShowcaseTab; label: string; icon: React.ReactNode }[] = [
  { id: 'graph', label: 'Investigation Graph', icon: <Network className="w-3.5 h-3.5" /> },
  { id: 'timeline', label: 'Timeline', icon: <Clock className="w-3.5 h-3.5" /> },
  { id: 'evidence', label: 'Evidence', icon: <Archive className="w-3.5 h-3.5" /> },
  { id: 'intel', label: 'Threat Intel', icon: <Radio className="w-3.5 h-3.5" /> },
];

const SCENARIO_ORDER: SimulationScenarioId[] = ['phishing', 'bec', 'benign'];

function getNodeStroke(tone: NodeTone): { stroke: string; text: string } {
  switch (tone) {
    case 'primary':
      return { stroke: '#08b4ed', text: '#38bdf8' };
    case 'malicious':
      return { stroke: '#f43f5e', text: '#fb7185' };
    case 'suspicious':
      return { stroke: '#fbbf24', text: '#fbbf24' };
    case 'enriched':
      return { stroke: '#a855f7', text: '#c084fc' };
    case 'benign':
      return { stroke: '#10b981', text: '#34d399' };
    case 'neutral':
    default:
      return { stroke: '#64748b', text: '#94a3b8' };
  }
}

function getAuthChipClasses(state: AuthCheckState): string {
  switch (state) {
    case 'PASS':
      return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400';
    case 'FAIL':
      return 'border-rose-500/30 bg-rose-500/10 text-rose-400';
    case 'NONE':
      return 'border-amber-500/30 bg-amber-500/10 text-amber-400';
    case 'PENDING':
    default:
      return 'border-slate-800 bg-slate-900/60 text-slate-400';
  }
}

export const ProductShowcase: React.FC = () => {
  const auth = useAuth();
  const [scenarioId, setScenarioId] = useState<SimulationScenarioId>('phishing');
  const [activeTab, setActiveTab] = useState<ShowcaseTab>('graph');
  const [currentStep, setCurrentStep] = useState<number>(
    SIMULATION_SCENARIOS.phishing.steps.length
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [autoReplay, setAutoReplay] = useState<boolean>(true);
  const [interactionTick, setInteractionTick] = useState<number>(0);
  const [selectedNodeId, setSelectedNodeId] = useState<string>(
    SIMULATION_SCENARIOS.phishing.defaultFocusNodeId
  );

  // Interactive Graph Pan & Drag State
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [panOffsets, setPanOffsets] = useState<Record<string, { x: number; y: number }>>({});
  const [nodeOverrides, setNodeOverrides] = useState<
    Record<string, Record<string, { x: number; y: number }>>
  >({});
  const [isDraggingCanvas, setIsDraggingCanvas] = useState<boolean>(false);
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const dragRef = useRef<{
    mode: 'canvas' | 'node';
    nodeId?: string;
    startSvgX: number;
    startSvgY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const scenario = SIMULATION_SCENARIOS[scenarioId];
  const totalSteps = scenario.steps.length;
  const activeStepData = scenario.steps[Math.min(currentStep, totalSteps) - 1] || scenario.steps[0];
  const panOffset = panOffsets[scenarioId] || { x: 0, y: 0 };

  const getNodePosition = useCallback(
    (node: SimGraphNode) => {
      const override = nodeOverrides[scenarioId]?.[node.id];
      return override || { x: node.x, y: node.y };
    },
    [nodeOverrides, scenarioId]
  );

  const hasCustomLayout =
    Boolean(panOffsets[scenarioId] && (panOffsets[scenarioId].x !== 0 || panOffsets[scenarioId].y !== 0)) ||
    Boolean(nodeOverrides[scenarioId] && Object.keys(nodeOverrides[scenarioId]).length > 0);

  // Playback step cadence (respects prefers-reduced-motion)
  useEffect(() => {
    if (!isPlaying) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const intervalMs = prefersReduced ? 1100 : 850;

    const timer = window.setInterval(() => {
      setCurrentStep((prev) => {
        if (prev >= totalSteps) {
          setIsPlaying(false);
          return totalSteps;
        }
        const next = prev + 1;
        const stepObj = scenario.steps[next - 1];
        if (stepObj?.focusNodeId) {
          setSelectedNodeId(stepObj.focusNodeId);
        }
        return next;
      });
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [isPlaying, totalSteps, scenario]);

  // Auto-replay after 5 seconds when simulation reaches the end (paused while dragging)
  useEffect(() => {
    if (!autoReplay || isPlaying || currentStep < totalSteps || isDraggingCanvas || draggingNodeId) {
      return;
    }

    const replayTimer = window.setTimeout(() => {
      setCurrentStep(1);
      setSelectedNodeId(scenario.steps[0]?.focusNodeId || scenario.defaultFocusNodeId);
      setIsPlaying(true);
    }, 5000);

    return () => window.clearTimeout(replayTimer);
  }, [autoReplay, isPlaying, currentStep, totalSteps, isDraggingCanvas, draggingNodeId, interactionTick, scenario]);

  const clientToSvgPoint = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const ctm = svg.getScreenCTM();
    if (ctm) {
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      const transformed = pt.matrixTransform(ctm.inverse());
      return { x: transformed.x, y: transformed.y };
    }
    const rect = svg.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / Math.max(1, rect.width)) * 640,
      y: ((clientY - rect.top) / Math.max(1, rect.height)) * 360,
    };
  }, []);

  const handleCanvasPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    const pt = clientToSvgPoint(e.clientX, e.clientY);
    dragRef.current = {
      mode: 'canvas',
      startSvgX: pt.x,
      startSvgY: pt.y,
      origX: panOffset.x,
      origY: panOffset.y,
      moved: false,
    };
    setIsDraggingCanvas(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleNodePointerDown = (e: React.PointerEvent<SVGGElement>, node: SimGraphNode, isUnlocked: boolean) => {
    if (!isUnlocked || e.button !== 0) return;
    e.stopPropagation();
    const pt = clientToSvgPoint(e.clientX, e.clientY);
    const pos = getNodePosition(node);
    dragRef.current = {
      mode: 'node',
      nodeId: node.id,
      startSvgX: pt.x,
      startSvgY: pt.y,
      origX: pos.x,
      origY: pos.y,
      moved: false,
    };
    setDraggingNodeId(node.id);
    svgRef.current?.setPointerCapture(e.pointerId);
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const pt = clientToSvgPoint(e.clientX, e.clientY);
    const dx = pt.x - drag.startSvgX;
    const dy = pt.y - drag.startSvgY;

    if (Math.hypot(dx, dy) > 3) {
      drag.moved = true;
    }

    if (drag.mode === 'canvas') {
      const nextX = Math.max(-180, Math.min(180, drag.origX + dx));
      const nextY = Math.max(-110, Math.min(110, drag.origY + dy));
      setPanOffsets((prev) => ({
        ...prev,
        [scenarioId]: { x: nextX, y: nextY },
      }));
    } else if (drag.mode === 'node' && drag.nodeId) {
      const targetId = drag.nodeId;
      const nextX = Math.max(28, Math.min(612, drag.origX + dx));
      const nextY = Math.max(28, Math.min(332, drag.origY + dy));
      setNodeOverrides((prev) => ({
        ...prev,
        [scenarioId]: {
          ...(prev[scenarioId] || {}),
          [targetId]: { x: nextX, y: nextY },
        },
      }));
    }
  };

  const handleSvgPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag) return;

    if (drag.mode === 'node' && drag.nodeId && !drag.moved) {
      setSelectedNodeId(drag.nodeId);
    }

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
    setIsDraggingCanvas(false);
    setDraggingNodeId(null);
    setInteractionTick((t) => t + 1);
  };

  const handleResetGraphLayout = () => {
    setPanOffsets((prev) => ({ ...prev, [scenarioId]: { x: 0, y: 0 } }));
    setNodeOverrides((prev) => {
      const next = { ...prev };
      delete next[scenarioId];
      return next;
    });
    setInteractionTick((t) => t + 1);
  };

  const handleSelectScenario = (nextId: SimulationScenarioId) => {
    const nextScenario = SIMULATION_SCENARIOS[nextId];
    setScenarioId(nextId);
    setCurrentStep(1);
    setSelectedNodeId(nextScenario.defaultFocusNodeId);
    setAutoReplay(true);
    setIsPlaying(true);
  };

  const handleTogglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
      setAutoReplay(false);
      return;
    }
    if (currentStep >= totalSteps) {
      setCurrentStep(1);
      setSelectedNodeId(scenario.steps[0]?.focusNodeId || scenario.defaultFocusNodeId);
    }
    setAutoReplay(true);
    setIsPlaying(true);
  };

  const handleStepForward = () => {
    setIsPlaying(false);
    setInteractionTick((t) => t + 1);
    setCurrentStep((prev) => {
      const next = prev >= totalSteps ? 1 : prev + 1;
      const stepObj = scenario.steps[next - 1];
      if (stepObj?.focusNodeId) {
        setSelectedNodeId(stepObj.focusNodeId);
      }
      return next;
    });
  };

  const handleReset = () => {
    setIsPlaying(false);
    setCurrentStep(totalSteps);
    setSelectedNodeId(scenario.defaultFocusNodeId);
    handleResetGraphLayout();
  };

  const handleJumpToStep = (stepNum: number) => {
    setIsPlaying(false);
    setInteractionTick((t) => t + 1);
    setCurrentStep(stepNum);
    const stepObj = scenario.steps[stepNum - 1];
    if (stepObj?.focusNodeId) {
      setSelectedNodeId(stepObj.focusNodeId);
    }
  };

  const handleLaunchLiveWorkspace = async () => {
    if (!auth.isAuthenticated) {
      await authStore.login('investigator@ashielder.io', 'demo');
    }
    uiStore.navigate('/overview');
  };

  const handleAnalyzeRealEmail = async () => {
    if (!auth.isAuthenticated) {
      await authStore.login('investigator@ashielder.io', 'demo');
    }
    uiStore.openWorkflowModal('eml');
  };

  const unlockedNodes = useMemo(
    () => scenario.nodes.filter((n) => n.unlockStep <= currentStep),
    [scenario.nodes, currentStep]
  );

  const unlockedEdges = useMemo(
    () => scenario.edges.filter((e) => e.unlockStep <= currentStep),
    [scenario.edges, currentStep]
  );

  const unlockedEvidence = useMemo(
    () => scenario.evidence.filter((ev) => ev.unlockStep <= currentStep),
    [scenario.evidence, currentStep]
  );

  const unlockedIocs = useMemo(
    () => scenario.iocs.filter((ioc) => ioc.unlockStep <= currentStep),
    [scenario.iocs, currentStep]
  );

  const unlockedMitre = useMemo(
    () => scenario.mitre.filter((m) => m.unlockStep <= currentStep),
    [scenario.mitre, currentStep]
  );

  const selectedNode: SimGraphNode = useMemo(() => {
    const found = unlockedNodes.find((n) => n.id === selectedNodeId);
    return found || unlockedNodes[0] || scenario.nodes[0];
  }, [unlockedNodes, selectedNodeId, scenario.nodes]);

  const currentRiskScore = activeStepData.riskScore;
  const isComplete = currentStep >= totalSteps;

  const annotations: Record<ShowcaseTab, string> = {
    graph: 'Interactive entity graph — click any active node to inspect telemetry and traverse relationships',
    timeline: 'Chronological execution trace — click any event step to jump and focus the correlated artifact',
    evidence: 'Tamper-evident evidence ledger — click any artifact row to inspect its source entity',
    intel: 'Threat intelligence enrichment with IOC reputation and MITRE ATT&CK technique correlation',
  };

  return (
    <section
      id="technology"
      className="py-20 px-4 sm:px-6 border-t border-slate-800/60"
      aria-labelledby="showcase-heading"
    >
      <div className="max-w-7xl mx-auto">
        <p className="text-xs font-mono font-bold text-sky-400 tracking-wider mb-4">
          Investigator Workspace
        </p>
        <h2
          id="showcase-heading"
          className="text-3xl sm:text-4xl font-black text-white tracking-tight max-w-2xl leading-tight mb-4"
        >
          Built for Real Investigations.
        </h2>
        <p className="text-slate-400 text-base max-w-xl mb-10 leading-relaxed">
          Experience the AShieldER investigator workbench. Switch threat scenarios, replay the
          forensic pipeline step by step, and inspect live entity relationships.
        </p>

        {/* Simulated SaaS Product Workbench Frame (div:nth-of-type(1)) */}
        <div className="bg-[#0c1322] border border-slate-700/80 rounded-xl overflow-hidden shadow-2xl shadow-black/50">
          {/* 1. Top Workspace Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[#070b14] border-b border-slate-800">
            {/* Left: Window Dots + Case Breadcrumb */}
            <div className="flex items-center gap-3 min-w-0">
              <div className="hidden sm:flex gap-1.5 shrink-0" aria-hidden="true">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-700" />
                <span className="w-2.5 h-2.5 rounded-full bg-slate-700" />
                <span className="w-2.5 h-2.5 rounded-full bg-slate-700" />
              </div>
              <div className="flex items-center gap-2 text-xs font-mono min-w-0">
                <span className="text-slate-400 hidden md:inline whitespace-nowrap">
                  Investigator Workspace
                </span>
                <span className="text-slate-600 hidden md:inline" aria-hidden="true">
                  /
                </span>
                <span className="text-slate-200 font-semibold whitespace-nowrap">
                  Case #{scenario.caseId}
                </span>
              </div>
            </div>

            {/* Center: Scenario Switcher & Replay Controls */}
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Scenario Preset Switcher */}
              <div
                className="flex items-center gap-0.5 p-0.5 bg-[#0c1322] border border-slate-800 rounded-lg"
                role="group"
                aria-label="Threat simulation scenario presets"
              >
                {SCENARIO_ORDER.map((id) => {
                  const item = SIMULATION_SCENARIOS[id];
                  const active = id === scenarioId;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleSelectScenario(id)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                        active
                          ? 'bg-slate-800 text-white shadow-xs'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {item.shortLabel}
                    </button>
                  );
                })}
              </div>

              {/* Playback Controls */}
              <div
                className="flex items-center gap-1 p-0.5 bg-[#0c1322] border border-slate-800 rounded-lg"
                role="group"
                aria-label="Simulation playback controls"
              >
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="px-2.5 py-1 rounded-md text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                  aria-label={isPlaying ? 'Pause simulation' : currentStep >= totalSteps ? 'Replay simulation' : 'Play simulation'}
                >
                  {isPlaying ? (
                    <>
                      <Pause className="w-3 h-3" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3" />
                      <span>{currentStep >= totalSteps ? 'Replay' : 'Play'}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleStepForward}
                  className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                  aria-label="Step forward one stage"
                  title="Step forward"
                >
                  <StepForward className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={handleReset}
                  className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                  aria-label="Show full completed state"
                  title="Jump to completed verdict"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>

                <span className="px-2 text-[11px] font-mono tabular-nums text-slate-400 border-l border-slate-800 whitespace-nowrap shrink-0">
                  Step {currentStep}/{totalSteps}
                </span>
              </div>

              {/* Primary Launch CTA */}
              <Button
                variant="primary"
                size="sm"
                onClick={handleLaunchLiveWorkspace}
                rightIcon={<ExternalLink className="w-3 h-3" aria-hidden="true" />}
                className="bg-sky-600 hover:bg-sky-500 border-sky-400/40 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Open Live App
              </Button>
            </div>
          </div>

          {/* 2. Main 3-Column Simulated SaaS Workbench */}
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left Rail: Case Context, Live Risk Score, Auth Matrix & Scrubber */}
            <aside className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-800 bg-[#080d18] p-4 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                {/* Case Header & Verdict */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-slate-400">Active Case</span>
                    {isComplete ? (
                      <SeverityBadge severity={scenario.verdict} size="sm" showIcon />
                    ) : (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-sky-500/30 bg-sky-500/10 text-sky-400 text-[10px] font-mono font-semibold">
                        ANALYZING
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-semibold text-white leading-snug">
                    {scenario.subject}
                  </h3>
                  <div className="text-[11px] font-mono text-slate-400 space-y-1 pt-1">
                    <p className="truncate">
                      <span className="text-slate-500">From: </span>
                      {scenario.sender}
                    </p>
                    <p className="truncate">
                      <span className="text-slate-500">Origin: </span>
                      {scenario.originIp}
                    </p>
                  </div>
                </div>

                {/* Live Composite Risk Score */}
                <div className="pt-3 border-t border-slate-800/80 space-y-2">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[11px] font-mono text-slate-400">Risk Score</span>
                    <span
                      className={`text-lg font-bold font-mono tabular-nums ${
                        currentRiskScore >= 80
                          ? 'text-rose-400'
                          : currentRiskScore >= 50
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                      }`}
                    >
                      {currentRiskScore}
                      <span className="text-xs text-slate-500 font-normal">/100</span>
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        currentRiskScore >= 80
                          ? 'bg-rose-500'
                          : currentRiskScore >= 50
                          ? 'bg-amber-400'
                          : 'bg-emerald-500'
                      }`}
                      style={{ width: `${currentRiskScore}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                    <span>Confidence</span>
                    <span className="tabular-nums text-slate-300">
                      {isComplete ? `${scenario.confidencePct}%` : `${Math.min(99, 45 + currentStep * 7)}%`}
                    </span>
                  </div>
                </div>

                {/* Live Authentication Posture */}
                <div className="pt-3 border-t border-slate-800/80 space-y-2">
                  <span className="text-[11px] font-mono text-slate-400 block">
                    Authentication Matrix
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['spf', 'dkim', 'dmarc'] as const).map((proto) => {
                      const val = activeStepData.authState[proto];
                      return (
                        <div
                          key={proto}
                          className={`px-2 py-1.5 rounded border text-center transition-colors ${getAuthChipClasses(
                            val
                          )}`}
                        >
                          <span className="block text-[10px] font-mono uppercase opacity-80">
                            {proto}
                          </span>
                          <span className="block text-[10px] font-mono font-bold mt-0.5">
                            {val}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Interactive Step Scrubber */}
              <div className="pt-3 border-t border-slate-800/80 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="text-slate-400">Pipeline Stage</span>
                  <span className="text-sky-400 tabular-nums">
                    {activeStepData.time}
                  </span>
                </div>
                <div className="grid grid-cols-7 gap-1" role="group" aria-label="Jump to pipeline step">
                  {scenario.steps.map((s) => {
                    const reached = s.step <= currentStep;
                    const isCurrent = s.step === currentStep;
                    return (
                      <button
                        key={s.step}
                        type="button"
                        onClick={() => handleJumpToStep(s.step)}
                        className={`h-6 rounded text-[10px] font-mono font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400 ${
                          isCurrent
                            ? 'bg-sky-600 text-white'
                            : reached
                            ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                            : 'bg-slate-900/60 text-slate-600 hover:text-slate-400'
                        }`}
                        aria-label={`Jump to step ${s.step}: ${s.title}`}
                        title={`Step ${s.step}: ${s.title}`}
                      >
                        {s.step}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-400 leading-snug line-clamp-2 min-h-[30px]">
                  {activeStepData.title}
                </p>
              </div>
            </aside>

            {/* Center Viewport: Multi-Tab Forensic Workspace */}
            <div className="lg:col-span-6 flex flex-col bg-[#070b14]">
              {/* Tab Bar */}
              <div
                className="flex items-center overflow-x-auto border-b border-slate-800 bg-[#070b14]/80"
                role="tablist"
                aria-label="Forensic investigator views"
              >
                {TABS.map((tab) => {
                  const count =
                    tab.id === 'graph'
                      ? unlockedNodes.length
                      : tab.id === 'timeline'
                      ? currentStep
                      : tab.id === 'evidence'
                      ? unlockedEvidence.length
                      : unlockedIocs.length + unlockedMitre.length;

                  return (
                    <button
                      key={tab.id}
                      id={`tab-${tab.id}`}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-mono font-medium transition-colors border-b-2 -mb-px whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400 ${
                        activeTab === tab.id
                          ? 'text-sky-400 border-sky-400 bg-sky-500/5'
                          : 'text-slate-400 border-transparent hover:text-slate-200'
                      }`}
                      aria-selected={activeTab === tab.id}
                      aria-controls={`panel-${tab.id}`}
                      role="tab"
                    >
                      {tab.icon}
                      <span>{tab.label}</span>
                      <span className="text-[10px] text-slate-500 tabular-nums ml-0.5">
                        ({count})
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Active Tab Panel */}
              <div
                id={`panel-${activeTab}`}
                role="tabpanel"
                aria-labelledby={`tab-${activeTab}`}
                tabIndex={0}
                className="flex-1 focus-visible:outline-none"
              >
                {activeTab === 'graph' && (
                  <div className="h-[380px] relative bg-[#070b14] overflow-hidden select-none">
                    <svg
                      ref={svgRef}
                      width="100%"
                      height="100%"
                      viewBox="0 0 640 360"
                      preserveAspectRatio="xMidYMid meet"
                      role="img"
                      aria-label={`Interactive entity relationship graph for ${scenario.subject}. Drag background to shift canvas or drag nodes to rearrange.`}
                      onPointerDown={handleCanvasPointerDown}
                      onPointerMove={handleSvgPointerMove}
                      onPointerUp={handleSvgPointerUp}
                      onPointerCancel={handleSvgPointerUp}
                      onDoubleClick={handleResetGraphLayout}
                      style={{
                        touchAction: 'none',
                        cursor: isDraggingCanvas || draggingNodeId ? 'grabbing' : 'grab',
                      }}
                    >
                      <defs>
                        <radialGradient id="sim-pg-glow" cx="50%" cy="50%" r="50%">
                          <stop offset="0%" stopColor="#08b4ed" stopOpacity="0.06" />
                          <stop offset="100%" stopColor="transparent" />
                        </radialGradient>
                        <marker
                          id="sim-pg-arrow"
                          markerWidth="7"
                          markerHeight="7"
                          refX="6"
                          refY="3.5"
                          orient="auto"
                        >
                          <path d="M0,0 L0,7 L7,3.5 z" fill="#38bdf8" fillOpacity="0.8" />
                        </marker>
                      </defs>

                      <rect width="640" height="360" fill="url(#sim-pg-glow)" />

                      {/* Pannable & Interactive Graph Layer */}
                      <g transform={`translate(${panOffset.x}, ${panOffset.y})`}>
                        {/* Extended forensic grid so panning stays grounded */}
                        {[-160, -80, 0, 80, 160, 240, 320, 400, 480, 560, 640, 720, 800].map((x) => (
                          <line
                            key={`vg-${x}`}
                            x1={x}
                            y1={-180}
                            x2={x}
                            y2={540}
                            stroke="rgba(30,41,59,0.35)"
                            strokeWidth="1"
                          />
                        ))}
                        {[-90, 0, 90, 180, 270, 360, 450].map((y) => (
                          <line
                            key={`hg-${y}`}
                            x1={-240}
                            y1={y}
                            x2={880}
                            y2={y}
                            stroke="rgba(30,41,59,0.35)"
                            strokeWidth="1"
                          />
                        ))}

                        {/* Relationship Edges */}
                        {scenario.edges.map((edge) => {
                          const fromNode = scenario.nodes.find((n) => n.id === edge.from);
                          const toNode = scenario.nodes.find((n) => n.id === edge.to);
                          if (!fromNode || !toNode) return null;

                          const fromPos = getNodePosition(fromNode);
                          const toPos = getNodePosition(toNode);
                          const isUnlocked = edge.unlockStep <= currentStep;
                          const isHighlighted =
                            isUnlocked &&
                            (edge.from === selectedNode.id || edge.to === selectedNode.id);

                          const dx = toPos.x - fromPos.x;
                          const dy = toPos.y - fromPos.y;
                          const len = Math.hypot(dx, dy) || 1;
                          const x2 = toPos.x - (dx / len) * (toNode.radius + 4);
                          const y2 = toPos.y - (dy / len) * (toNode.radius + 4);

                          return (
                            <line
                              key={edge.id}
                              x1={fromPos.x}
                              y1={fromPos.y}
                              x2={x2}
                              y2={y2}
                              stroke={isHighlighted ? '#38bdf8' : '#475569'}
                              strokeOpacity={isUnlocked ? (isHighlighted ? 0.9 : 0.35) : 0.08}
                              strokeWidth={isHighlighted ? 2.2 : 1.4}
                              strokeDasharray={isUnlocked ? undefined : '4 4'}
                              markerEnd={isUnlocked ? 'url(#sim-pg-arrow)' : undefined}
                            />
                          );
                        })}

                        {/* Draggable & Clickable Entity Nodes */}
                        {scenario.nodes.map((node) => {
                          const pos = getNodePosition(node);
                          const isUnlocked = node.unlockStep <= currentStep;
                          const isSelected = isUnlocked && node.id === selectedNode.id;
                          const isBeingDragged = draggingNodeId === node.id;
                          const isNeighbor =
                            isUnlocked && selectedNode.connectedIds.includes(node.id);
                          const colors = getNodeStroke(node.tone);
                          const dimmed = isUnlocked && !isSelected && !isNeighbor;

                          return (
                            <g
                              key={node.id}
                              transform={`translate(${pos.x}, ${pos.y})`}
                              role={isUnlocked ? 'button' : undefined}
                              tabIndex={isUnlocked ? 0 : -1}
                              aria-label={
                                isUnlocked
                                  ? `Inspect or drag ${node.entityType}: ${node.sublabel}`
                                  : `Locked entity: ${node.entityType}`
                              }
                              onPointerDown={(e) => handleNodePointerDown(e, node, isUnlocked)}
                              onKeyDown={(e) => {
                                if (isUnlocked && (e.key === 'Enter' || e.key === ' ')) {
                                  e.preventDefault();
                                  setSelectedNodeId(node.id);
                                }
                              }}
                              style={{
                                cursor: isUnlocked ? (isBeingDragged ? 'grabbing' : 'grab') : 'default',
                                opacity: isUnlocked ? (dimmed ? 0.55 : 1) : 0.16,
                                transition: isBeingDragged ? 'none' : 'opacity 200ms ease',
                              }}
                              className="focus:outline-none"
                            >
                              {(isSelected || isBeingDragged) && (
                                <circle
                                  r={node.radius + 6}
                                  fill="none"
                                  stroke="#38bdf8"
                                  strokeOpacity={0.7}
                                  strokeWidth={1.5}
                                  strokeDasharray="3 3"
                                />
                              )}
                              <circle
                                r={node.radius}
                                fill="#0c1322"
                                stroke={isSelected || isBeingDragged ? '#38bdf8' : colors.stroke}
                                strokeWidth={isSelected || isBeingDragged ? 2.5 : 1.75}
                              />
                              <text
                                y={-3}
                                textAnchor="middle"
                                fontSize="9"
                                fill={colors.text}
                                fontFamily="monospace"
                                fontWeight="bold"
                              >
                                {node.label}
                              </text>
                              <text
                                y={9}
                                textAnchor="middle"
                                fontSize="7.5"
                                fill="#94a3b8"
                                fontFamily="monospace"
                              >
                                {node.sublabel}
                              </text>
                            </g>
                          );
                        })}
                      </g>
                    </svg>

                    {/* Graph Legend */}
                    <div className="absolute top-3 right-3 bg-[#0c1322]/90 border border-slate-800 rounded-lg px-2.5 py-2 space-y-1 pointer-events-none">
                      {[
                        { color: 'bg-rose-500', label: 'Malicious' },
                        { color: 'bg-amber-400', label: 'Suspicious' },
                        { color: 'bg-emerald-500', label: 'Benign' },
                        { color: 'bg-purple-500', label: 'Enriched' },
                        { color: 'bg-sky-400', label: 'Primary' },
                      ].map(({ color, label }) => (
                        <div key={label} className="flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full ${color}`} />
                          <span className="text-[11px] font-mono text-slate-400">{label}</span>
                        </div>
                      ))}
                    </div>

                    {/* Bottom Graph Status Counter */}
                    <div className="absolute bottom-3 left-3 flex items-center gap-2 pointer-events-none">
                      <Badge variant="info" size="sm" className="tabular-nums">
                        {unlockedNodes.length}/{scenario.nodes.length} nodes · {unlockedEdges.length} edges
                      </Badge>
                    </div>

                    {/* Interactive Drag/Shift Hint & Reset View */}
                    <div className="absolute bottom-3 right-3 flex items-center gap-2">
                      {hasCustomLayout && (
                        <button
                          type="button"
                          onClick={handleResetGraphLayout}
                          className="text-[11px] font-mono text-sky-400 hover:text-sky-300 bg-[#0c1322]/95 px-2 py-1 rounded border border-sky-500/30 cursor-pointer transition-colors"
                        >
                          Reset view
                        </button>
                      )}
                      <span className="hidden sm:inline text-[11px] font-mono text-slate-400 bg-[#070b14]/85 px-2 py-1 rounded border border-slate-800/80 pointer-events-none">
                        Drag nodes or shift canvas · Click to inspect
                      </span>
                    </div>
                  </div>
                )}

                {activeTab === 'timeline' && (
                  <div className="h-[380px] overflow-y-auto px-4 py-3 space-y-1.5">
                    {scenario.steps.map((ev) => {
                      const reached = ev.step <= currentStep;
                      const isCurrent = ev.step === currentStep;
                      return (
                        <button
                          key={ev.step}
                          type="button"
                          onClick={() => handleJumpToStep(ev.step)}
                          className={`w-full text-left flex gap-3 p-2 rounded-lg border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400 ${
                            isCurrent
                              ? 'border-sky-500/40 bg-sky-500/5'
                              : reached
                              ? 'border-transparent hover:bg-slate-800/40'
                              : 'border-transparent opacity-40 hover:opacity-75'
                          }`}
                        >
                          <div className="w-16 shrink-0 font-mono text-xs tabular-nums text-slate-400 pt-0.5">
                            {ev.time}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-mono font-semibold text-slate-100">
                                {ev.step}. {ev.title}
                              </span>
                              <ProvenanceLabel type={ev.provenance} size="xs" showIcon={false} />
                            </div>
                            <p className="text-xs font-mono text-slate-400 mt-0.5 leading-snug">
                              {ev.detail}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {activeTab === 'evidence' && (
                  <div className="h-[380px] overflow-y-auto divide-y divide-slate-800/60">
                    {unlockedEvidence.map((item) => {
                      const isNodeSelected = item.nodeId === selectedNode.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSelectedNodeId(item.nodeId)}
                          className={`w-full text-left flex items-start gap-3 px-4 py-3 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400 ${
                            isNodeSelected ? 'bg-sky-500/5' : 'hover:bg-slate-800/30'
                          }`}
                        >
                          <div className="w-7 h-7 rounded-md border border-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                            {item.provenance === 'THREAT INTELLIGENCE' ? (
                              <Radio className="w-3.5 h-3.5" />
                            ) : item.provenance === 'AI ANALYSIS' ? (
                              <Sparkles className="w-3.5 h-3.5" />
                            ) : item.provenance === 'ML DETECTION' ? (
                              <Cpu className="w-3.5 h-3.5" />
                            ) : item.provenance === 'ANALYST DECISION' ? (
                              <UserCheck className="w-3.5 h-3.5" />
                            ) : (
                              <Mail className="w-3.5 h-3.5" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                              <span className="text-xs font-mono font-semibold text-slate-200">
                                {item.label}
                              </span>
                              <ProvenanceLabel type={item.provenance} size="xs" />
                            </div>
                            <p className="text-xs font-mono text-slate-400 leading-snug break-words">
                              {item.detail}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                    {unlockedEvidence.length === 0 && (
                      <div className="h-full flex flex-col items-center justify-center text-center px-6">
                        <p className="text-xs font-mono text-slate-400">
                          Advance simulation steps to unlock forensic evidence artifacts.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'intel' && (
                  <div className="h-[380px] overflow-y-auto px-4 py-3 space-y-3">
                    {/* IOC Table */}
                    <div className="bg-[#080d18] border border-slate-800 rounded-lg overflow-hidden">
                      <div className="px-3 py-2 border-b border-slate-800 flex items-center justify-between">
                        <span className="text-xs font-mono font-semibold text-slate-300 flex items-center gap-2">
                          <Server className="w-3.5 h-3.5" />
                          Indicators of Compromise
                        </span>
                        <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                          {unlockedIocs.length} observed
                        </span>
                      </div>
                      <div className="divide-y divide-slate-800/60">
                        {unlockedIocs.map((item) => (
                          <button
                            key={item.ioc}
                            type="button"
                            onClick={() => setSelectedNodeId(item.nodeId)}
                            className="w-full text-left flex items-center gap-2 px-3 py-2 hover:bg-slate-800/30 transition-colors cursor-pointer"
                          >
                            <Badge
                              variant={
                                item.reputation === 'MALICIOUS'
                                  ? 'malicious'
                                  : item.reputation === 'SUSPICIOUS'
                                  ? 'suspicious'
                                  : 'benign'
                              }
                              size="sm"
                            >
                              {item.reputation}
                            </Badge>
                            <span className="text-xs font-mono text-slate-200 flex-1 truncate">
                              {item.ioc}
                            </span>
                            <span className="text-[11px] font-mono text-slate-500 shrink-0">
                              {item.type}
                            </span>
                            <div className="hidden sm:flex gap-1 shrink-0">
                              {item.tags.map((t) => (
                                <Badge key={t} variant="outline" size="sm">
                                  {t}
                                </Badge>
                              ))}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* MITRE ATT&CK Mappings */}
                    <div className="bg-[#080d18] border border-slate-800 rounded-lg overflow-hidden">
                      <div className="px-3 py-2 border-b border-slate-800 flex items-center justify-between">
                        <span className="text-xs font-mono font-semibold text-slate-300 flex items-center gap-2">
                          <Link2 className="w-3.5 h-3.5" />
                          MITRE ATT&amp;CK Mappings
                        </span>
                        <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                          {unlockedMitre.length} matched
                        </span>
                      </div>
                      <div className="p-3 space-y-2">
                        {unlockedMitre.length > 0 ? (
                          unlockedMitre.map((m) => (
                            <MitreBadge
                              key={m.technique}
                              technique={m.technique}
                              semanticTone={m.tone}
                              size="sm"
                              className="w-full"
                            />
                          ))
                        ) : (
                          <div className="py-3 flex items-center gap-2 text-xs font-mono text-emerald-400">
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>
                              {scenario.verdict === 'BENIGN'
                                ? 'No adversarial MITRE ATT&CK techniques detected in this baseline email.'
                                : 'Advance simulation to correlate MITRE ATT&CK tactics.'}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right Panel: Synchronized Entity Inspector */}
            <aside
              className="lg:col-span-3 border-t lg:border-t-0 lg:border-l border-slate-800 bg-[#080d18] p-4 flex flex-col justify-between gap-4"
              aria-label="Entity Inspector"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-800/80">
                  <div className="flex items-center gap-2 text-xs font-mono font-semibold text-slate-200">
                    <Crosshair className="w-3.5 h-3.5" />
                    <span>Entity Inspector</span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-500">
                    Step {selectedNode.unlockStep}
                  </span>
                </div>

                {/* Selected Entity Identity */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-slate-400">
                      {selectedNode.entityType}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border ${
                        selectedNode.tone === 'malicious'
                          ? 'text-rose-400 border-rose-500/30 bg-rose-500/10'
                          : selectedNode.tone === 'suspicious'
                          ? 'text-amber-400 border-amber-500/30 bg-amber-500/10'
                          : selectedNode.tone === 'benign'
                          ? 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10'
                          : selectedNode.tone === 'enriched'
                          ? 'text-purple-400 border-purple-500/30 bg-purple-500/10'
                          : 'text-sky-400 border-sky-500/30 bg-sky-500/10'
                      }`}
                    >
                      {selectedNode.tone === 'malicious' ? (
                        <ShieldAlert className="w-2.5 h-2.5" />
                      ) : selectedNode.tone === 'suspicious' ? (
                        <AlertTriangle className="w-2.5 h-2.5" />
                      ) : (
                        <CheckCircle2 className="w-2.5 h-2.5" />
                      )}
                      {selectedNode.label}
                    </span>
                  </div>

                  <p className="text-sm font-mono font-bold text-white break-all">
                    {selectedNode.sublabel}
                  </p>

                  <ProvenanceLabel type={selectedNode.provenance} size="xs" />

                  <p className="text-xs text-slate-400 leading-relaxed pt-1">
                    {selectedNode.summary}
                  </p>
                </div>

                {/* Structured Telemetry Key-Value Table */}
                <div className="pt-3 border-t border-slate-800/80 space-y-2">
                  <span className="text-[11px] font-mono text-slate-400 block">
                    Forensic Attributes
                  </span>
                  <div className="rounded-lg border border-slate-800 bg-[#070b14] divide-y divide-slate-800/70">
                    {selectedNode.attributes.map((attr) => (
                      <div
                        key={attr.key}
                        className="px-3 py-2 flex items-center justify-between gap-2 text-[11px] font-mono"
                      >
                        <span className="text-slate-500 shrink-0">{attr.key}</span>
                        <span className="text-slate-200 truncate text-right tabular-nums">
                          {attr.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Connected Entities Quick Pivot */}
              <div className="pt-3 border-t border-slate-800/80 space-y-2">
                <span className="text-[11px] font-mono text-slate-400 block">
                  Pivot Connected Nodes
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {selectedNode.connectedIds.map((targetId) => {
                    const target = scenario.nodes.find((n) => n.id === targetId);
                    if (!target) return null;
                    const unlocked = target.unlockStep <= currentStep;
                    return (
                      <button
                        key={target.id}
                        type="button"
                        disabled={!unlocked}
                        onClick={() => setSelectedNodeId(target.id)}
                        className={`px-2 py-1 rounded border text-[11px] font-mono flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                          unlocked
                            ? 'border-slate-700 bg-slate-900 text-slate-200 hover:border-sky-500/60 hover:text-white cursor-pointer'
                            : 'border-slate-800/60 bg-slate-900/30 text-slate-600 cursor-not-allowed'
                        }`}
                      >
                        <span>{target.label}</span>
                        <ArrowUpRight className="w-2.5 h-2.5" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </aside>
          </div>

          {/* 3. Bottom Bar: Annotation & Quick Live Launch */}
          <div className="px-4 py-2.5 bg-[#070b14]/90 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-mono text-slate-400 flex items-center gap-2 min-w-0">
              <Compass className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{annotations[activeTab]}</span>
            </p>

            <button
              type="button"
              onClick={handleAnalyzeRealEmail}
              className="text-xs font-mono font-medium text-sky-400 hover:text-sky-300 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400 rounded px-1.5 py-0.5"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Analyze Your Own .EML Specimen</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
