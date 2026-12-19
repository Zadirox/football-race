declare const warehouse: {
  start: (rng: () => number, cfg?: Record<string, number>) => any;
  step: (state: any, action: any, t: number) => boolean;
  view: (...args: any[]) => void;
  animate?: (...args: any[]) => void;
  tutorial: (...args: any[]) => any;
  review: (state: any) => unknown;
  dispose?: (...args: any[]) => void;
  suspend?: (...args: any[]) => void;
  hud?: (...args: any[]) => string;
  assets?: string[];
  resultReaction?: (...args: any[]) => unknown;
};
export default warehouse;
export declare function createShift(rng: () => number, cfg?: Record<string, number>): any;
export declare function advanceWarehouse(state: any, action: any, t: number): boolean;
export declare const WAREHOUSE_REVISION: unknown;
