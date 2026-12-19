export type PracticeScenario = 'practice' | 'cooldown-fixture';
export type PracticeTrialId = 'grinch' | 'snowman' | 'gift' | 'fan' | 'passenger' | 'magic' | 'chimneySanta' | 'manholeUltra';

type RawMasterService = {
  labMutation: (command: 'practice' | 'cooldown', value: true | PracticeTrialId) => unknown;
  discover: (id: PracticeTrialId) => unknown;
  now: () => number;
  snapshot: () => Readonly<Record<string, unknown>>;
} & Record<'status' | 'getAttempt' | 'getLast' | 'prepare' | 'start' | 'advance' | 'present' | 'recordDemoFault' | 'reconcile', (...args: unknown[]) => unknown>;

export type CreateMasterService = (options: { storage: null; lab: true }) => RawMasterService;

const scopedMethods = ['status', 'getAttempt', 'getLast', 'prepare', 'start', 'advance', 'present', 'recordDemoFault', 'reconcile'] as const;
const neutralProgress = Object.freeze({ solved: 0, total: 8, tier: null, complete: false });

/**
 * Isolated visual practice. A run creates a fresh original in-memory engine; no
 * imports, events, win grants, fake release keys, or credentials leave it.
 */
export function createVisualPractice(factory: CreateMasterService, id: PracticeTrialId, scenario: PracticeScenario) {
  const local = factory({ storage: null, lab: true });
  local.discover(id);
  if (scenario === 'practice') local.labMutation('practice', true);
  else local.labMutation('cooldown', id);

  const only = (method: (typeof scopedMethods)[number]) => (...args: unknown[]) => {
    if (args[0] !== id) throw new Error('В визуальной проверке открывается только выбранное испытание.');
    // A reference cooldown is read-only. It cannot start a real practice attempt.
    if (scenario === 'cooldown-fixture' && ['start', 'advance', 'present', 'recordDemoFault'].includes(method)) {
      throw new Error('В этой сцене проверяется только экран паузы.');
    }
    return local[method](...args);
  };
  return Object.freeze({
    now: () => local.now(),
    snapshot: () => ({
      serverTime: local.now(),
      progress: neutralProgress,
      collection: [],
      christmasEligible: false,
      storageAvailable: false,
      practice: scenario === 'practice',
    }),
    status: only('status'),
    getAttempt: only('getAttempt'),
    getLast: only('getLast'),
    prepare: only('prepare'),
    start: only('start'),
    advance: only('advance'),
    present: only('present'),
    recordDemoFault: only('recordDemoFault'),
    reconcile: only('reconcile'),
  });
}
