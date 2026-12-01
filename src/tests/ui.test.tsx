import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { defaultWorkflow } from '../config/defaultWorkflow';
import type { WorkflowExecution } from '../domain/execution';
import { RailroadMap } from '../renderers/railroad/RailroadMap';
import { ExecutionDetailsDrawer } from '../components/details/ExecutionDetailsDrawer';
import { ApprovalPanel } from '../components/approvals/ApprovalPanel';
import { useExecutionStore } from '../stores/executionStore';
import { useSimulationStore } from '../stores/simulationStore';
import { useUiStore } from '../stores/uiStore';

const runningExecution: WorkflowExecution = {
  id: 'RUN-1042',
  workflowId: 'software-delivery',
  status: 'running',
  createdAt: 0,
  startedAt: 0,
  currentStageId: 'build',
  stageStates: {
    depot: { nodeId: 'depot', status: 'passed', attempts: 1, startedAt: 0, completedAt: 500 },
    build: { nodeId: 'build', status: 'running', attempts: 1, startedAt: 500, durationMs: 2500 },
  },
  retries: 0,
  metadata: {
    title: 'feat(checkout): add idempotent payment intent',
    author: 'A. Rivera',
    branch: 'feature/checkout-intents',
    commitSha: 'c0de4f',
  },
};

beforeEach(() => {
  useExecutionStore.getState().reset();
  useUiStore.getState().selectExecution(undefined);
  useUiStore.getState().resetFilters();
});

describe('railroad renderer', () => {
  it('renders stations and trains with accessible names', () => {
    render(
      <RailroadMap
        workflow={defaultWorkflow}
        executions={[runningExecution]}
        events={[]}
        onExecutionSelect={() => undefined}
        onNodeSelect={() => undefined}
        simTime={800}
        reducedMotion
      />,
    );

    expect(
      screen.getByRole('button', { name: /Build, automated, status active/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /RUN-1042/i })).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: /Software Delivery isometric city map/i }),
    ).toBeInTheDocument();
  });

  it('disables the animated route highlight when reduced motion is requested', () => {
    const travelling: WorkflowExecution = {
      ...runningExecution,
      status: 'running',
      transition: {
        from: 'build',
        to: 'tests',
        routeId: 'build-tests',
        startAt: 0,
        endAt: 1000,
        reason: 'success',
      },
    };

    const { container, rerender } = render(
      <RailroadMap
        workflow={defaultWorkflow}
        executions={[travelling]}
        events={[]}
        onExecutionSelect={() => undefined}
        onNodeSelect={() => undefined}
        simTime={500}
        reducedMotion
      />,
    );
    expect(container.querySelector('.ft-track-active')).toBeNull();

    rerender(
      <RailroadMap
        workflow={defaultWorkflow}
        executions={[travelling]}
        events={[]}
        onExecutionSelect={() => undefined}
        onNodeSelect={() => undefined}
        simTime={500}
        reducedMotion={false}
      />,
    );
    expect(container.querySelector('.ft-track-active')).not.toBeNull();
  });

  it('selects an execution when its train is activated from the keyboard', async () => {
    const onSelect = vi.fn();
    render(
      <RailroadMap
        workflow={defaultWorkflow}
        executions={[runningExecution]}
        events={[]}
        onExecutionSelect={onSelect}
        onNodeSelect={() => undefined}
        simTime={800}
        reducedMotion
      />,
    );
    const train = screen.getByRole('button', { name: /RUN-1042/i });
    train.focus();
    await userEvent.keyboard('{Enter}');
    expect(onSelect).toHaveBeenCalledWith('RUN-1042');
  });
});

describe('product tower', () => {
  it.each([0, 1, 5, 9, 14])('renders exactly %i floor groups', (floors) => {
    const completed = Array.from({ length: floors }, (_, index) => ({
      ...runningExecution,
      id: `RUN-20${index}`,
      status: 'completed' as const,
      completedAt: 0,
      currentStageId: 'production',
    }));
    const { container } = render(
      <RailroadMap
        workflow={defaultWorkflow}
        executions={completed}
        events={[]}
        onExecutionSelect={() => undefined}
        onNodeSelect={() => undefined}
        simTime={0}
        reducedMotion
      />,
    );
    expect(container.querySelectorAll('[data-floor]')).toHaveLength(floors);
  });

  it('stacks floors as distinct setback bands', () => {
    const floors = 5;
    const completed = Array.from({ length: floors }, (_, index) => ({
      ...runningExecution,
      id: `RUN-30${index}`,
      status: 'completed' as const,
      completedAt: 0,
      currentStageId: 'production',
    }));
    const { container } = render(
      <RailroadMap
        workflow={defaultWorkflow}
        executions={completed}
        events={[]}
        onExecutionSelect={() => undefined}
        onNodeSelect={() => undefined}
        simTime={0}
        reducedMotion
      />,
    );

    const boxes = [...container.querySelectorAll('[data-floor]')].map((group) => {
      const points = [...group.querySelectorAll('polygon')].flatMap((polygon) =>
        (polygon.getAttribute('points') ?? '')
          .trim()
          .split(' ')
          .filter((pair) => pair.includes(','))
          .map((pair) => pair.split(',').map(Number) as [number, number]),
      );
      const xs = points.map(([x]) => x);
      const ys = points.map(([, y]) => y);
      return {
        width: Math.max(...xs) - Math.min(...xs),
        top: Math.min(...ys),
        bottom: Math.max(...ys),
      };
    });

    expect(boxes).toHaveLength(floors);
    for (let index = 1; index < boxes.length; index += 1) {
      // Each floor sits visibly above the previous one (a stack, not one block).
      const rise = boxes[index - 1]!.top - boxes[index]!.top;
      // At 1600x1000 the map svg renders ~1.32 CSS px per viewBox unit, so a
      // 8-unit rise is ~10.5 px on screen: each floor band is legible at 100%.
      expect(rise).toBeGreaterThanOrEqual(8);
      expect(rise).toBeLessThan(22);
      // Setbacks: higher floors are narrower.
      expect(boxes[index]!.width).toBeLessThanOrEqual(boxes[index - 1]!.width);
    }
    expect(boxes[floors - 1]!.width).toBeLessThan(boxes[0]!.width);
  });
});

describe('execution details drawer', () => {
  it('shows accurate execution details for the selected train', () => {
    useExecutionStore.getState().setSnapshot([runningExecution], []);
    useUiStore.getState().selectExecution('RUN-1042');
    render(<ExecutionDetailsDrawer />);

    expect(
      screen.getByRole('dialog', { name: /Execution details for RUN-1042/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('feat(checkout): add idempotent payment intent')).toBeInTheDocument();
    expect(screen.getByText('feature/checkout-intents')).toBeInTheDocument();
    expect(screen.getByText('Not required for this execution yet.')).toBeInTheDocument();
  });
});

describe('approval panel', () => {
  it('approves a pending human decision and resumes the execution', async () => {
    useSimulationStore.getState().launchScenario('waiting-approval');
    for (let index = 0; index < 400; index += 1) {
      if (useExecutionStore.getState().approvals.some((request) => request.status === 'pending'))
        break;
      useSimulationStore.getState().tick(120);
    }

    const pending = useExecutionStore
      .getState()
      .approvals.filter((request) => request.status === 'pending');
    expect(pending).toHaveLength(1);

    render(<ApprovalPanel />);
    const approve = await screen.findByRole('button', { name: /Approve/i });
    await userEvent.click(approve);

    await waitFor(() => {
      expect(useExecutionStore.getState().approvals[0]?.status).toBe('approved');
      expect(screen.queryByRole('button', { name: /Approve/i })).toBeNull();
    });
    expect(useExecutionStore.getState().executions[0]?.status).not.toBe('waiting');
  });
});
