export type WarehousePartsState = {
  items: ReadonlyArray<{ id: number; state: string; defective?: boolean; order?: number | null; product?: string }>;
  orders: ReadonlyArray<{ id: number; state: string; need?: readonly string[]; filled: readonly unknown[] }>;
};
export function projectWarehouseParts(
  state: WarehousePartsState,
  actions: ReadonlyArray<{ type: string; item?: number; to?: unknown }>,
): Map<number, number[]>;
