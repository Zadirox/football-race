// Display-only projection. A tentative slot is never counted towards a shipped
// order or used to validate an action. Removing a pending command clears it.
export function projectWarehouseParts(state, actions) {
  const projection = new Map();
  if (!actions.length) return projection;
  const items = new Map(state.items.map(item => [item.id, item]));
  const orders = new Map(state.orders.map(order => [order.id, order]));
  const seen = new Set();
  for (const action of actions) {
    if (action.type !== 'place' || typeof action.to !== 'number' || seen.has(action.item)) continue;
    seen.add(action.item);
    const item = items.get(action.item), order = orders.get(action.to);
    if (!item || item.state !== "waiting" || item.defective || item.order == null || order?.state !== 'open' || !order.need) continue;
    const parts = projection.get(order.id) ?? [];
    const index = order.need.findIndex((product, index) => product === item.product
      && !order.filled[index] && !parts.includes(index));
    if (index >= 0) { parts.push(index); projection.set(order.id, parts); }
  }
  return projection;
}
