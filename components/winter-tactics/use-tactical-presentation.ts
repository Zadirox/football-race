'use client';

import { useEffect, useRef, useState } from 'react';
import { acceptsTacticalReceipt, type TacticalPresentation, type TacticalPresentationIntent, type TacticalPresentationReceipt } from '@/lib/game/tactical-presentation';

export type TacticalTransport = (intent: TacticalPresentationIntent) => Promise<TacticalPresentationReceipt>;
type State =
  | { phase: 'selection' | 'confirm' | 'pending' }
  | { phase: 'effect' | 'result'; receipt: TacticalPresentationReceipt }
  | { phase: 'error'; message: string };

export function useTacticalPresentation(view: TacticalPresentation, submit: TacticalTransport) {
  const [state, setState] = useState<State>({ phase: 'selection' });
  const sequence = useRef(0);
  const pending = useRef(false);
  const seen = useRef(new Set<string>());
  useEffect(() => () => { sequence.current++; pending.current = false; }, []);
  function reset() {
    sequence.current++;
    pending.current = false;
    setState({ phase: 'selection' });
  }
  async function activate(intent: TacticalPresentationIntent) {
    if (pending.current) return;
    pending.current = true;
    const token = ++sequence.current;
    setState({ phase: 'pending' });
    try {
      const receipt = await submit(intent);
      if (sequence.current !== token) return;
      if (!acceptsTacticalReceipt(intent, view, receipt) || seen.current.has(receipt.eventId)) {
        throw new Error('incompatible-visual-receipt');
      }
      seen.current.add(receipt.eventId);
      if (seen.current.size > 64) seen.current.delete(seen.current.values().next().value!);
      setState({ phase: receipt.kind === 'played' ? 'effect' : 'result', receipt });
    } catch {
      if (sequence.current === token) setState({ phase: 'error', message: 'Не удалось получить подтверждение. Сцена не была запущена.' });
    } finally {
      if (token === sequence.current) pending.current = false;
    }
  }
  function finish() {
    setState(current => current.phase === 'effect' ? { phase: 'result', receipt: current.receipt } : current);
  }
  return { state, reset, activate, finish, confirm: () => setState({ phase: 'confirm' }) };
}
