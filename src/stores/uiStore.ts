import { create } from 'zustand';
import type { EventGroup, WorkflowEventType } from '../domain/events';
import type { ExecutionStatus } from '../domain/execution';
import type { EnvironmentName } from '../config/theme';

export interface EventFilters {
  executionId: string | 'all';
  stageId: string | 'all';
  status: ExecutionStatus | 'all';
  group: EventGroup;
}

interface UiStore {
  selectedExecutionId?: string;
  selectedStageId?: string;
  environment: EnvironmentName;
  eventFilters: EventFilters;
  mapZoom: number;
  autoScroll: boolean;
  detailsOpen: boolean;
  historyOpen: boolean;
  selectExecution: (executionId?: string) => void;
  selectStage: (stageId?: string) => void;
  setEnvironment: (environment: EnvironmentName) => void;
  setFilter: <K extends keyof EventFilters>(key: K, value: EventFilters[K]) => void;
  setAutoScroll: (enabled: boolean) => void;
  setMapZoom: (zoom: number) => void;
  closeDetails: () => void;
  setHistoryOpen: (open: boolean) => void;
  resetFilters: () => void;
}

const initialFilters: EventFilters = {
  executionId: 'all',
  stageId: 'all',
  status: 'all',
  group: 'all',
};

export const useUiStore = create<UiStore>((set) => ({
  selectedExecutionId: undefined,
  selectedStageId: undefined,
  environment: 'Demo',
  eventFilters: initialFilters,
  mapZoom: 1,
  autoScroll: true,
  detailsOpen: false,
  historyOpen: false,
  selectExecution: (executionId) =>
    set({ selectedExecutionId: executionId, detailsOpen: Boolean(executionId) }),
  selectStage: (stageId) => set({ selectedStageId: stageId }),
  setEnvironment: (environment) => set({ environment }),
  setFilter: (key, value) =>
    set((state) => ({ eventFilters: { ...state.eventFilters, [key]: value } })),
  setAutoScroll: (autoScroll) => set({ autoScroll }),
  setMapZoom: (zoom) => set({ mapZoom: Math.min(2, Math.max(1, zoom)) }),
  closeDetails: () => set({ detailsOpen: false, selectedExecutionId: undefined }),
  setHistoryOpen: (historyOpen) => set({ historyOpen }),
  resetFilters: () => set({ eventFilters: initialFilters }),
}));

export function filterEvents(
  events: import('../domain/events').WorkflowEvent[],
  filters: EventFilters,
) {
  return events.filter((event) => {
    if (filters.executionId !== 'all' && event.executionId !== filters.executionId) return false;
    if (filters.stageId !== 'all' && event.stageId !== filters.stageId) return false;
    if (filters.status !== 'all' && event.status !== filters.status) return false;
    if (filters.group !== 'all') {
      const group = eventGroupOf(event.type);
      if (group !== filters.group) return false;
    }
    return true;
  });
}

function eventGroupOf(type: WorkflowEventType): Exclude<EventGroup, 'all'> {
  if (type.startsWith('approval') || type === 'changes.requested') return 'approval';
  if (type.startsWith('deployment')) return 'deployment';
  if (type.startsWith('stage')) return 'stage';
  return 'execution';
}
