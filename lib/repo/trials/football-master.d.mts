export declare function footballSpec(id: 'fan' | 'manholeUltra'): {
  start: (rng: () => number, cfg: Record<string, number>) => any;
  step: (state: any, action: any, t: number) => boolean;
  review: (state: any) => unknown;
  view: (...args: any[]) => void;
  tutorial: (...args: any[]) => void;
  present?: (state: any) => boolean;
  assets?: string[];
  css?: string;
  preload?: unknown;
};
