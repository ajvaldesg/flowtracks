/**
 * Workflow domain model.
 *
 * A workflow is data, never code. The simulation engine, renderer and provider
 * adapters all consume `WorkflowDefinition`; none of them may hard-code stage
 * names or ordering.
 */

export type WorkflowNodeType = 'queue' | 'automated' | 'human' | 'terminal';

export interface WorkflowNode {
  id: string;
  label: string;
  type: WorkflowNodeType;
  description?: string;
  /** Inclusive simulation duration range in milliseconds. */
  durationRange?: [number, number];
  /** Retries allowed for failures that route back into this stage's flow. */
  maxRetries?: number;
  /** 0..1 probability used by the simulation engine when no scenario overrides it. */
  failureProbability?: number;
  /** Optional visual grouping used by the railroad renderer. */
  lane?: number;
  /** Emits deployment.* lifecycle events for this stage. */
  deployment?: boolean;
}

export type RouteCondition =
  'start' | 'success' | 'failure' | 'retry' | 'approved' | 'rejected' | 'changes_requested';

export interface WorkflowRoute {
  id: string;
  from: string;
  to: string;
  condition: RouteCondition;
  label?: string;
  /**
   * Optional guard: every key must equal the execution metadata value.
   * Conditional routes are evaluated before unconditional ones (see
   * `selectSuccessRoute`), so a bypass can sit after the default route in the
   * array and still win when its guard matches.
   */
  when?: Record<string, string>;
}

export interface WorkflowDefinition {
  id: string;
  name: string;
  version: string;
  description?: string;
  nodes: WorkflowNode[];
  routes: WorkflowRoute[];
  /** Node where new executions are created. Defaults to the first queue node. */
  startNodeId?: string;
}

export interface WorkflowValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Structural validation for workflow definitions. Provider adapters and the
 * "import workflow" path must call this before a definition reaches the
 * simulation engine or renderer.
 */
export function validateWorkflow(definition: unknown): WorkflowValidationResult {
  const errors: string[] = [];

  if (typeof definition !== 'object' || definition === null) {
    return { valid: false, errors: ['Workflow definition must be an object.'] };
  }

  const wf = definition as Partial<WorkflowDefinition>;

  for (const field of ['id', 'name', 'version'] as const) {
    if (typeof wf[field] !== 'string' || !wf[field]?.trim()) {
      errors.push(`Workflow "${field}" is required and must be a non-empty string.`);
    }
  }

  if (!Array.isArray(wf.nodes) || wf.nodes.length === 0) {
    errors.push('Workflow must define at least one node.');
    return { valid: false, errors };
  }

  const nodeIds = new Set<string>();
  wf.nodes.forEach((node, index) => {
    if (!node || typeof node !== 'object') {
      errors.push(`Node at index ${index} must be an object.`);
      return;
    }
    if (!node.id?.trim()) errors.push(`Node at index ${index} is missing an id.`);
    else if (nodeIds.has(node.id)) errors.push(`Duplicate node id "${node.id}".`);
    else nodeIds.add(node.id);

    if (!node.label?.trim()) errors.push(`Node "${node.id ?? index}" is missing a label.`);
    if (!['queue', 'automated', 'human', 'terminal'].includes(node.type)) {
      errors.push(`Node "${node.id ?? index}" has an invalid type "${String(node.type)}".`);
    }
    if (node.durationRange) {
      const [min, max] = node.durationRange;
      if (!Number.isFinite(min) || !Number.isFinite(max) || min < 0 || max < min) {
        errors.push(`Node "${node.id ?? index}" has an invalid durationRange.`);
      }
    }
    if (
      node.failureProbability !== undefined &&
      (node.failureProbability < 0 || node.failureProbability > 1)
    ) {
      errors.push(`Node "${node.id ?? index}" failureProbability must be between 0 and 1.`);
    }
  });

  if (!Array.isArray(wf.routes) || wf.routes.length === 0) {
    errors.push('Workflow must define at least one route.');
    return { valid: false, errors };
  }

  const routeIds = new Set<string>();
  wf.routes.forEach((route, index) => {
    if (!route || typeof route !== 'object') {
      errors.push(`Route at index ${index} must be an object.`);
      return;
    }
    if (!route.id?.trim()) errors.push(`Route at index ${index} is missing an id.`);
    else if (routeIds.has(route.id)) errors.push(`Duplicate route id "${route.id}".`);
    else routeIds.add(route.id);

    if (!nodeIds.has(route.from))
      errors.push(`Route "${route.id}" starts at unknown node "${route.from}".`);
    if (!nodeIds.has(route.to))
      errors.push(`Route "${route.id}" ends at unknown node "${route.to}".`);
    if (
      ![
        'start',
        'success',
        'failure',
        'retry',
        'approved',
        'rejected',
        'changes_requested',
      ].includes(route.condition)
    ) {
      errors.push(`Route "${route.id}" has an invalid condition "${String(route.condition)}".`);
    }
    if (route.from === route.to && route.condition !== 'retry') {
      errors.push(`Route "${route.id}" loops on itself without the "retry" condition.`);
    }
    if (route.when !== undefined) {
      if (typeof route.when !== 'object' || route.when === null || Array.isArray(route.when)) {
        errors.push(`Route "${route.id}" has an invalid "when" guard (must be an object).`);
      } else {
        for (const [key, value] of Object.entries(route.when)) {
          if (typeof value !== 'string') {
            errors.push(`Route "${route.id}" has a non-string "when" value for "${key}".`);
          }
        }
      }
    }
  });

  const startNodeId = wf.startNodeId ?? wf.nodes.find((n) => n.type === 'queue')?.id;
  if (!startNodeId) errors.push('Workflow must define a startNodeId or include a queue node.');
  else if (!nodeIds.has(startNodeId)) errors.push(`startNodeId "${startNodeId}" does not exist.`);

  return { valid: errors.length === 0, errors };
}

export function getNode(workflow: WorkflowDefinition, nodeId: string): WorkflowNode | undefined {
  return workflow.nodes.find((node) => node.id === nodeId);
}

export function getStartNodeId(workflow: WorkflowDefinition): string {
  return (
    workflow.startNodeId ??
    workflow.nodes.find((n) => n.type === 'queue')?.id ??
    workflow.nodes[0]!.id
  );
}

export function routesFrom(workflow: WorkflowDefinition, nodeId: string): WorkflowRoute[] {
  return workflow.routes.filter((route) => route.from === nodeId);
}

/** True when every guard key matches the execution metadata. */
export function matchesRouteWhen(
  route: WorkflowRoute,
  metadata: Record<string, string | undefined>,
): boolean {
  if (!route.when) return false;
  return Object.entries(route.when).every(([key, value]) => metadata[key] === value);
}

/**
 * Success/start successor for one execution.
 *
 * Precedence (deterministic):
 * 1. guarded routes (`when`) whose guard matches, in declaration order;
 * 2. otherwise the first unguarded success/start route, in declaration order.
 *
 * This lets a workflow keep a plain happy-path edge and add conditional bypasses
 * after it without changing the common path.
 */
export function selectSuccessRoute(
  workflow: WorkflowDefinition,
  nodeId: string,
  metadata: Record<string, string | undefined> = {},
): WorkflowRoute | undefined {
  const candidates = routesFrom(workflow, nodeId).filter(
    (route) => route.condition === 'success' || route.condition === 'start',
  );
  return (
    candidates.find((route) => route.when && matchesRouteWhen(route, metadata)) ??
    candidates.find((route) => !route.when)
  );
}

/** Primary (unguarded) successor of a node. */
export function findSuccessRoute(
  workflow: WorkflowDefinition,
  nodeId: string,
): WorkflowRoute | undefined {
  return routesFrom(workflow, nodeId).find(
    (route) => route.condition === 'success' || route.condition === 'start',
  );
}
