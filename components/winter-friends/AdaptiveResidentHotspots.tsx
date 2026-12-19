'use client';

import { useEffect, useRef, type CSSProperties, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { residents, type ResidentId } from '../winter-master/map-residents/catalog';
import type { ResidentsRuntime } from '../winter-master/map-residents/runtime';
import { dragSlop, fromBody, fromFragments, toPath, type ResidentHitboxSource, type Zone } from './hitboxes';

type Props = {
  viewport: HTMLElement;
  map: HTMLElement;
  runtime: ResidentsRuntime;
  bounds: RefObject<ResidentHitboxSource>;
  blocked: boolean;
  onPlay: (id: ResidentId) => void;
};

const toZone = (el: Element, parent: DOMRect, pad = 0): Zone | null => {
  const box = el.getBoundingClientRect();
  return box.width > 0 && box.height > 0
    ? [box.left - parent.left - pad, box.top - parent.top - pad, box.right - parent.left + pad, box.bottom - parent.top + pad]
    : null;
};

/** Original V6.2 silhouette projection, wired into the Next map's gesture and event layers. */
export function AdaptiveResidentHotspots({ viewport, map, runtime, bounds, blocked, onPlay }: Props) {
  const overlay = useRef<HTMLDivElement>(null);
  const elements = useRef(new Map<ResidentId, HTMLButtonElement>());
  const labels = useRef(new Map<ResidentId, HTMLSpanElement>());
  const pointer = useRef<{ id: number; actor: ResidentId; type: string; x: number; y: number; moved: boolean } | null>(null);

  useEffect(() => {
    const layer = overlay.current;
    if (!layer) return;
    let dirty = true, transform = '', canvas: Element | null = null, frame = 0;
    let screen: Zone | null = null, clip: Zone = [0, 0, 0, 0], exclusions: Zone[] = [];
    const marks = new Map<ResidentId, string>();
    const touch = matchMedia('(pointer:coarse)');
    const invalidate = () => { dirty = true; };
    const observer = new MutationObserver(invalidate);
    observer.observe(map, { childList: true, subtree: true });
    const resize = new ResizeObserver(invalidate);
    resize.observe(layer);
    const hide = (id: ResidentId, button: HTMLButtonElement) => {
      if (!button.hidden) { button.hidden = true; runtime.hover(id, false); }
      labels.current.get(id)?.setAttribute('hidden', '');
      marks.delete(id);
    };
    const move = (e: PointerEvent) => {
      const current = pointer.current;
      if (current?.id === e.pointerId && Math.hypot(e.clientX - current.x, e.clientY - current.y) > dragSlop(current.type)) current.moved = true;
    };
    const multi = (e: PointerEvent) => {
      if (pointer.current && pointer.current.id !== e.pointerId && e.pointerType === 'touch') pointer.current.moved = true;
    };
    const cancel = (e: PointerEvent) => {
      if (pointer.current?.id === e.pointerId) pointer.current = null;
    };
    window.addEventListener('pointermove', move, { capture: true, passive: true });
    window.addEventListener('pointerup', move, { capture: true, passive: true });
    window.addEventListener('pointercancel', cancel, { capture: true, passive: true });
    window.addEventListener('pointerdown', multi, { capture: true, passive: true });

    const update = () => {
      const currentTransform = map.style.transform;
      if (dirty || transform !== currentTransform || !canvas?.isConnected) {
        const node = map.querySelector('.winter-egg-overlay-layer canvas');
        if (canvas !== node) {
          if (canvas) resize.unobserve(canvas);
          canvas = node;
          if (canvas) resize.observe(canvas);
        }
        const rect = layer.getBoundingClientRect();
        screen = canvas ? toZone(canvas, rect) : null;
        clip = [0, 0, rect.width, rect.height];
        exclusions = Array.from(map.querySelectorAll('button[data-map-hotspot],button.winter-egg__hit,[data-resident-hit-blocker]')).flatMap(el => {
          if (el.closest('[hidden]')) return [];
          const box = toZone(el, rect, .65);
          return box && box[2] > 0 && box[3] > 0 && box[0] < rect.width && box[1] < rect.height ? [box] : [];
        });
        dirty = false; transform = currentTransform;
      }
      const occupied = exclusions.slice();
      const poses = bounds.current;
      const front = [...residents].sort((a, b) => (poses[b.id]?.torsoAnchor[1] ?? -10) - (poses[a.id]?.torsoAnchor[1] ?? -10));
      for (const role of front) {
        const button = elements.current.get(role.id);
        if (!button) continue;
        const body = poses[role.id], actor = runtime.actors[role.id];
        if (blocked || !runtime.enabled || runtime.paused || runtime.visiting() || actor.state === 'SharedScene' || actor.state === 'Returning' || !screen || !body) {
          hide(role.id, button); continue;
        }
        const parts = fromBody(body, screen, clip, occupied, touch.matches);
        const box = fromFragments(parts);
        if (!box) { hide(role.id, button); continue; }
        for (const { box: fragment } of parts) occupied.push(fragment);
        const [left, top, right, bottom] = box;
        const path = toPath(parts, left, top);
        const pixel = (n: number) => Math.round(n * 8) * .125;
        const mark = [pixel(left), pixel(top), pixel(right - left), pixel(bottom - top), path].join('/');
        if (marks.get(role.id) === mark && !button.hidden) continue;
        marks.set(role.id, mark);
        Object.assign(button.style, { left: left + 'px', top: top + 'px', width: (right - left) + 'px', height: (bottom - top) + 'px', clipPath: 'path("' + path + '")' });
        button.hidden = false;
        const label = labels.current.get(role.id);
        if (label) { label.style.left = (left + right) / 2 + 'px'; label.style.top = top + 'px'; label.hidden = false; }
      }
      frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return () => {
      cancelAnimationFrame(frame); observer.disconnect(); resize.disconnect(); pointer.current = null;
      for (const id of elements.current.keys()) runtime.hover(id, false);
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', move, true);
      window.removeEventListener('pointercancel', cancel, true);
      window.removeEventListener('pointerdown', multi, true);
    };
  }, [map, viewport, runtime, bounds, blocked]);

  return createPortal(<div ref={overlay} className="winter-resident-hotspots">
    {residents.map(r => <div key={r.id} className="winter-resident-slot" style={{ '--resident-accent': r.accent } as CSSProperties}>
      <button type="button" className="winter-resident-hotspot" data-testid={'resident-hit-' + r.id}
        data-map-hotspot="true" hidden aria-label={'Житель города: ' + r.name}
        ref={el => { if (el) elements.current.set(r.id, el); else elements.current.delete(r.id); }}
        onPointerDown={e => { if (e.isPrimary && e.button === 0) pointer.current = { id: e.pointerId, actor: r.id, type: e.pointerType, x: e.clientX, y: e.clientY, moved: false }; }}
        onPointerEnter={e => { if (e.pointerType !== 'touch' && !e.buttons) runtime.hover(r.id, true); }}
        onPointerLeave={() => runtime.hover(r.id, false)}
        onFocus={() => runtime.hover(r.id, true)}
        onBlur={() => runtime.hover(r.id, false)}
        onClick={e => {
          const down = pointer.current; pointer.current = null;
          e.stopPropagation();
          if (e.detail !== 0 && down?.actor === r.id && (down.moved || Math.hypot(e.clientX - down.x, e.clientY - down.y) > dragSlop(down.type))) return;
          onPlay(r.id);
        }} />
      <span className="winter-resident-hint" hidden aria-hidden="true"
        ref={el => { if (el) labels.current.set(r.id, el); else labels.current.delete(r.id); }}>{r.name}</span>
    </div>)}
  </div>, viewport);
}
