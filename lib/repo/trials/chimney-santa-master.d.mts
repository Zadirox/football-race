type SantaPiece = {
  axis: 'H' | 'V';
  fixed: number;
  size: number;
  type: 'santa' | 'stone' | 'crate' | 'gift' | 'pine' | 'iron';
};
type Move = { piece: number; delta: number };
type LogEntry = Move & { type: 'move' | 'undo' };

export type ChimneyInput = { type: 'move'; piece: number; delta: number } | { type: 'select'; piece: number } | { type: 'undo' };
export type ChimneyState = {
  parts: SantaPiece[];
  pos: number[];
  initialPos: number[];
  moveLog: LogEntry[];
  layout: number;
  profile: 'deduction' | 'classic';
  selected: number;
  history: Move[];
  moves: number;
  undos: number;
  slide: Move | null;
  deadline: number;
  result: { at: number; won: boolean; reason: string; score: string } | null;
};

export function santaLayouts(settings?: { advanced?: boolean }): { parts: SantaPiece[]; pos: number[] }[];
export function solveSanta(parts: SantaPiece[], positions: number[], limit?: number): { distance: number; moves: Move[]; explored: number } | null;
export function start(rng: () => number, settings: { round: number; advancedRate: number }): ChimneyState;
export function step(state: ChimneyState, action: ChimneyInput | { type: 'tick' }, elapsedMs: number): boolean;
export function review(state: ChimneyState): {
  version: 1;
  game: 'chimneySanta';
  summary: string;
  stats: { label: string; value: number }[];
  actions: LogEntry[];
  board: { width: number; height: number; steps: { label: string; moved?: string; pieces: {
    id: string; label: string; x: number; y: number; w: number; h: number; image: string; role: 'target' | 'block';
  }[] }[] };
} | null;
