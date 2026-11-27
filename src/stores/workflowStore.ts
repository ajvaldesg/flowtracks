import { create } from 'zustand';
import { defaultWorkflow } from '../config/defaultWorkflow';
import { validateWorkflow, type WorkflowDefinition } from '../domain/workflow';

interface WorkflowStore {
  workflow: WorkflowDefinition;
  definitions: WorkflowDefinition[];
  lastError: string | null;
  /** Validates before adopting. Invalid definitions never reach the engine. */
  applyWorkflow: (definition: unknown) => { valid: boolean; errors: string[] };
  reset: () => void;
}

export const useWorkflowStore = create<WorkflowStore>((set) => ({
  workflow: defaultWorkflow,
  definitions: [defaultWorkflow],
  lastError: null,
  applyWorkflow: (definition) => {
    const result = validateWorkflow(definition);
    if (!result.valid) {
      set({ lastError: result.errors.join(' ') });
      return result;
    }
    const workflow = definition as WorkflowDefinition;
    set((state) => ({
      workflow,
      definitions: [...state.definitions.filter((item) => item.id !== workflow.id), workflow],
      lastError: null,
    }));
    return result;
  },
  reset: () => set({ workflow: defaultWorkflow, definitions: [defaultWorkflow], lastError: null }),
}));
