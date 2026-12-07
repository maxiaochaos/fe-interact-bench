export interface ViewportSpec {
  name: string;
  width: number;
  height: number;
}

export interface TaskWeights {
  l2: number;
  l3: number;
  l4: number;
}

export interface TaskMeta {
  id: string;
  title: string;
  description?: string;
  timeoutMs?: number;
  strictRuntimeErrors?: boolean;
  viewports?: ViewportSpec[];
  weights?: TaskWeights;
}

export interface RuntimeErrorEntry {
  source: 'pageerror' | 'console.error';
  message: string;
  phase: 'l2' | 'l3' | 'l4';
  timestamp: number;
}

export interface L1Result {
  passed: boolean;
  tscPassed: boolean;
  buildPassed: boolean;
  tscOutput: string;
  buildOutput: string;
  runtimeErrors: RuntimeErrorEntry[];
  runtimePenaltyMultiplier: number;
}

export interface L2CaseResult {
  title: string;
  passed: boolean;
  durationMs: number;
  error?: string;
}

export interface L2Result {
  score: number;
  passedAssertions: number;
  totalAssertions: number;
  cases: L2CaseResult[];
}

export interface RectBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface GeometryViolation {
  type:
    | 'horizontal-overflow'
    | 'occluded-element'
    | 'offscreen-element'
    | 'text-overlap'
    | 'clipped-text'
    | 'small-touch-target';
  message: string;
  selector?: string;
  rect?: RectBox;
}

export interface ViewportGeometryResult {
  viewport: ViewportSpec;
  score: number;
  passed: boolean;
  scrollWidth: number;
  innerWidth: number;
  violations: GeometryViolation[];
  screenshotPath?: string;
  screenshotBase64?: string;
}

export interface L3Result {
  score: number;
  viewports: ViewportGeometryResult[];
}

export interface A11yViolationSummary {
  id: string;
  impact: string;
  description: string;
  help: string;
  helpUrl: string;
  nodes: number;
  targets: string[];
}

export interface L4Result {
  score: number;
  criticalCount: number;
  seriousCount: number;
  moderateCount: number;
  minorCount: number;
  violations: A11yViolationSummary[];
}

export interface GenerationMeta {
  latencyMs: number;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

export interface EvaluationResult {
  taskId: string;
  taskTitle: string;
  model?: string;
  candidateDir: string;
  timestamp: string;
  durationMs: number;
  generationMeta?: GenerationMeta;
  l1Gate: 0 | 1;
  l1: L1Result;
  l2: L2Result;
  l3: L3Result;
  l4: L4Result;
  weights: TaskWeights;
  rawScore: number;
  finalScore: number;
}

export interface ModelRunSummary {
  model: string;
  timestamp: string;
  baseUrl?: string;
  averageScore: number;
  tasks: EvaluationResult[];
}

export const DEFAULT_VIEWPORTS: ViewportSpec[] = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'mobile', width: 375, height: 812 },
];

export const DEFAULT_WEIGHTS: TaskWeights = {
  l2: 0.55,
  l3: 0.25,
  l4: 0.2,
};
