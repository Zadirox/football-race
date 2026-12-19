/**
 * Own a Warehouse gesture from the press until release/cancel. The surface,
 * not the moving/rendered parcel, owns capture. This does not hold a parcel
 * past its eligibility window or predict the result of a drop.
 */
export function bindWarehousePointer(shell, { signal, findTarget, onTap, onDrop, onMiss, record }) {
  const view = shell.ownerDocument.defaultView;
  const doc = shell.ownerDocument;
  const options = { signal };
  const dragThreshold = 4;
  let active = null;
  let hoverFrame = 0;
  let suppressClick = null;

  function lookup(x, y) {
    const target = findTarget(doc.elementFromPoint(x, y));
    return target && shell.contains(target) ? target : null;
  }

  function clear(reason) {
    const drag = active;
    if (!drag) return;
    active = null; // releasePointerCapture can emit lostpointercapture.
    if (hoverFrame) { view.cancelAnimationFrame(hoverFrame); hoverFrame = 0; }
    drag.hover?.removeAttribute('data-wh-hover');
    drag.source.removeAttribute('data-wh-pressed-source');
    drag.source.removeAttribute('data-wh-drag-source');
    drag.ghost?.remove();
    if (shell.hasPointerCapture(drag.id)) shell.releasePointerCapture(drag.id);
    if (reason) record?.('warehouse-cancel', { item: drag.itemId, reason });
  }

  shell.addEventListener('pointerdown', (event) => {
    suppressClick = null;
    if (active || !event.isPrimary || event.button !== 0) return;
    const source = event.target.closest?.('[data-wh-item]');
    if (!source || !shell.contains(source) || source.disabled) return;
    const image = source.querySelector('img');
    if (!image) return;
    const rect = source.getBoundingClientRect();
    const drag = {
      source, id: event.pointerId, itemId: Number(source.dataset.whItem),
      startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY,
      width: rect.width, height: rect.height, image,
      ghost: null, hover: null,
    };
    try { shell.setPointerCapture(event.pointerId); }
    catch {
      // The browser has already invalidated this pointer. No stale action.
      record?.('warehouse-cancel', { item: drag.itemId, reason: 'capture-unavailable' });
      return;
    }
    active = drag;
    source.setAttribute('data-wh-pressed-source', '');
    source.focus({ preventScroll: true });
    event.preventDefault();
    event.stopPropagation();
    record?.('warehouse-grab', { item: drag.itemId, input: event.pointerType });
  }, options);

  shell.addEventListener('pointermove', (event) => {
    const drag = active;
    if (!drag || drag.id !== event.pointerId) return;
    event.stopPropagation();
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (!drag.ghost) {
      if (Math.hypot(drag.x - drag.startX, drag.y - drag.startY) < dragThreshold) return;
      const ghost = doc.createElement('img');
      ghost.className = 'wh-pointer-ghost';
      ghost.src = drag.image.currentSrc || drag.image.src;
      ghost.alt = '';
      ghost.draggable = false;
      ghost.setAttribute('aria-hidden', 'true');
      ghost.style.width = drag.width + 'px';
      ghost.style.height = drag.height + 'px';
      drag.ghost = ghost;
      drag.source.setAttribute('data-wh-drag-source', '');
      (shell.closest('dialog') || doc.body).append(ghost);
      record?.('warehouse-drag-start', { item: drag.itemId });
    }
    drag.ghost.style.transform = `translate3d(${drag.x}px,${drag.y}px,0) translate(-50%,-50%)`;
    // Pointer devices can send more moves than display frames. Do not do a
    // synchronous hit-test for every one. Release always uses a fresh hit-test.
    if (!hoverFrame) hoverFrame = view.requestAnimationFrame(() => {
      hoverFrame = 0;
      if (active !== drag) return;
      const target = lookup(drag.x, drag.y);
      if (target === drag.hover) return;
      drag.hover?.removeAttribute('data-wh-hover');
      target?.setAttribute('data-wh-hover', '');
      drag.hover = target;
    });
  }, options);

  shell.addEventListener('pointerup', (event) => {
    const drag = active;
    if (!drag || drag.id !== event.pointerId) return;
    event.stopPropagation();
    // A native mouse/pen can release at a new position even when the last move
    // was coalesced. Respect the distance of the actual release.
    const dragged = !!drag.ghost || Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) >= dragThreshold;
    const target = dragged ? lookup(event.clientX, event.clientY) : null;
    suppressClick = { id: drag.id, source: drag.source };
    clear();
    if (target) {
      record?.('warehouse-release', { item: drag.itemId, target: target.dataset.whTo });
      onDrop(drag.itemId, target);
    } else if (dragged) {
      record?.('warehouse-cancel', { item: drag.itemId, reason: 'outside-target' });
      onMiss?.(drag.itemId, 'outside-target');
    } else {
      onTap(drag.itemId);
    }
  }, options);

  // The keyboard and assistive activation path stays delegated to native clicks.
  shell.addEventListener('click', (event) => {
    if (event.detail <= 0 || !suppressClick) return;
    const marker = suppressClick;
    suppressClick = null;
    if (event.pointerId === marker.id || event.target === shell || marker.source.contains(event.target)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, { signal, capture: true });

  shell.addEventListener('dragstart', (event) => event.preventDefault(), options);
  shell.addEventListener('pointercancel', (event) => { if (active?.id === event.pointerId) clear('pointer-cancel'); }, options);
  shell.addEventListener('lostpointercapture', (event) => { if (active?.id === event.pointerId) clear('lost-capture'); }, options);
  view.addEventListener('blur', () => clear('window-blur'), options);
  view.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && active) {
      event.preventDefault();
      event.stopPropagation();
      clear('escape');
    }
  }, { signal, capture: true });
  doc.addEventListener('visibilitychange', () => { if (doc.hidden) clear('document-hidden'); }, options);
  signal.addEventListener('abort', () => clear(), { once: true });
  return {
    clear,
    removeSource(source) {
      if (active?.source !== source) return;
      const item = active.itemId;
      clear('item-unavailable');
      onMiss?.(item, 'item-unavailable');
    },
  };
}
