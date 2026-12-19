declare const claw: {
  assets: string[];
  start: (rng: () => number, cfg?: Record<string, number>) => any;
  step: (state: any, action: any, t: number) => boolean;
  view: (...args: any[]) => void;
  tutorial: (...args: any[]) => any;
  animate?: (...args: any[]) => void;
  hud?: (...args: any[]) => string;
  present?: (state: any) => boolean;
  review: (state: any, result?: any) => unknown;
  inspectFrame?: (...args: any[]) => unknown;
  dispose?: (...args: any[]) => void;
  suspend?: (...args: any[]) => void;
  outro?: (...args: any[]) => void;
};
export default claw;
