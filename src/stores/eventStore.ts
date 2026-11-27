import { create } from 'zustand';
import type { WorkflowEvent } from '../domain/events';

interface EventStore {
  events: WorkflowEvent[];
  setEvents: (events: WorkflowEvent[]) => void;
  reset: () => void;
}

export const useEventStore = create<EventStore>((set) => ({
  events: [],
  setEvents: (events) => set({ events }),
  reset: () => set({ events: [] }),
}));
