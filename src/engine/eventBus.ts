export type Listener<T> = (payload: T) => void;

/**
 * Minimal typed event bus. The simulation engine emits domain events here and
 * infrastructure (stores, loggers, future telemetry) subscribes. UI components
 * never mutate simulation state directly.
 */
export class EventBus<T> {
  private listeners = new Set<Listener<T>>();

  subscribe(listener: Listener<T>): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(payload: T): void {
    for (const listener of this.listeners) listener(payload);
  }

  clear(): void {
    this.listeners.clear();
  }
}
