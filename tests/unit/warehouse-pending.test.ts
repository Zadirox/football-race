import { expect, it } from 'vitest';
import { projectWarehouseParts } from '../../public/trials/chaos/warehouse-pending.js';

it('projects only compatible pending items to distinct unopened slots without crediting a shipment', () => {
  const item = { state: 'waiting', defective: false, order: 1, product: 'ball' };
  const state = {
    items: [{ ...item, id: 1 }, { ...item, id: 2 }, { ...item, id: 3, defective: true }],
    orders: [{ id: 1, state: 'open', need: ['ball', 'ball'], filled: ['', ''] }],
  };
  const queue = [1, 2, 3].map(id => ({ type: 'place', item: id, to: 1 }));
  expect(projectWarehouseParts(state, queue).get(1)).toEqual([0, 1]);
  expect(state.orders[0]?.filled).toEqual(['', '']);
  expect(projectWarehouseParts(state, []).size).toBe(0);
  expect(projectWarehouseParts(state, [queue[2]!]).size).toBe(0);
  state.items[0]!.state = 'sorted';
  state.orders[0]!.filled[0] = 'ball';
  expect(projectWarehouseParts(state, queue).get(1)).toEqual([1]);
});
