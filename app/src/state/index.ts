/**
 * State Bridge Layer (src/state)
 * Single entry point connecting UI (src/ui) to Store, Domain Facades, Workers, and DB.
 */
export { useGameStore } from './gameStore';
export type { ActiveTab } from './gameStore';
export * from './facades';
