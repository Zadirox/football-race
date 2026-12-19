import { WINTER_EVENT_RULES } from '@/lib/game/winter-event-rules';
import {
  mechanicIntent, WINTER_MECHANIC_PRESENTATION, type MechanicCommand, type MechanicMazeTile,
  type MechanicSnapshot, type MechanicOption, type MechanicTransport, type WinterMechanicCode,
} from '@/lib/game/winter-mechanic-presentation';

export type PreviewScenario = 'normal' | 'denied' | 'offline' | 'empty';

const accept = (label: string): MechanicCommand => ({ token: 'preview:continue', label, kind: 'accept' });
const decline: MechanicCommand = { token: 'preview:decline', label: 'Отказаться', kind: 'decline' };
const refresh: MechanicCommand = { token: 'preview:refresh', label: 'Обновить статус', kind: 'refresh' };
const option = (id: string, label: string, detail?: string, disabledReason?: string): MechanicOption =>
  ({ token: `preview:option:${id}`, label, detail, disabledReason });
const decision = (prompt: string, label: string, confirmation: string,
  selection?: { legend: string; role: 'choice' | 'target'; options: readonly MechanicOption[] }, mayDecline = false,
): MechanicSnapshot['phase'] => ({ kind: 'decision', prompt, confirmation, selection, action: accept(label), ...(mayDecline ? { decline } : {}) });
const notice = (text: string): MechanicSnapshot['phase'] => ({ kind: 'notice', text, action: accept('Показать квитанцию QA') });
const mazeTiles = [
  'entry','ice','ice','wall','unseen','unseen',
  'wall','wall','ice','wall','unseen','unseen',
  'unseen','wall','ice','ice','ice','unseen',
  'unseen','unseen','wall','wall','ice','unseen',
  'unseen','unseen','unseen','unseen','ice','ice',
  'unseen','unseen','unseen','wall','wall','exit',
] as const satisfies readonly MechanicMazeTile[];

const direction = (id: string, label: string): MechanicCommand => ({ token: `preview:move:${id}`, label, kind: 'move' });
const moveRight = direction('right','Вправо');
const moveDown = direction('down','Вниз');

export function winterMechanicFixture(code: WinterMechanicCode, scenario: PreviewScenario, sampleId: string, previewStartedAt?: number): MechanicSnapshot {
  let phase: MechanicSnapshot['phase'];
  switch (code) {
    case '38': phase = decision('Выбери остановку из предложенных сервером.', 'Подтвердить поездку', 'Запросить эту остановку. Новая позиция появится только после серверного ответа.',
      { legend:'Остановки · пример', role:'choice', options:[option('short','Ближняя · +2'),option('middle','Средняя · +4'),option('far','Дальняя · +6')] }, true); break;
    case '39': phase = notice('Образец предупреждения перед следующим броском. Деление здесь не выполняется.'); break;
    case '40': phase = { kind:'waiting', title:'Подарок не определён', text:'Утверждённый пул ещё не настроен. Здесь нет выбора или фиктивного подарка.', refresh }; break;
    case '41': phase = decision('На ёлке три закрытых коробки.', 'Отправить выбор коробки', 'В подтверждённом режиме можно выбрать одну коробку. Содержимое открывает сервер.',
      { legend:'Закрытые коробки', role:'choice', options:[option('a','Коробка 1'),option('b','Коробка 2'),option('c','Коробка 3')] }); break;
    case '42': {
      const offer = decision('Образец приглашения на дуэль. Дальше сервер публикует допустимые действия раунда.',
        'Подтвердить участие', 'Принять приглашение. Здесь раунд и результат не разыгрываются.', undefined);
      phase = offer.kind === 'decision' ? { ...offer, round: { current:1, total:WINTER_EVENT_RULES.snowballs.rounds }, windowEndsAt: previewStartedAt === undefined ? undefined : new Date(previewStartedAt + WINTER_EVENT_RULES.snowballs.entryWindowMs).toISOString() } : offer;
      break;
    }
    case '43': phase = notice('Образец сообщения о следующем точном прогнозе. Прогноз и кубик не меняются.'); break;
    case '44': phase = decision('Предложение агента. Цена: один золотой кубик.', 'Подтвердить обмен', 'Сервер проверит наличие золотого кубика, допустимую карточку и подтвердит обмен атомарно.'); break;
    case '45': phase = decision('Сравни три предложенных предмета. Взять можно один.', 'Отправить выбор предмета', 'Предмет и место в инвентаре подтверждает игра.',
      { legend:'Образцы предложений', role:'choice', options:[option('shield','Щит'),option('cleanse','Очищение'),option('trip','Подножка')] }); break;
    case '46': phase = notice('Образец уведомления о досмотре. Никакой предмет здесь не выбирается и не списывается.'); break;
    case '47': phase = decision('Выбери кубик из доступных для вклада.', 'Подтвердить вклад', 'Срок 48 часов и состав возврата подтверждает игра. Этот пример не блокирует кубик.',
      { legend:'Пример списка кубиков', role:'choice', options:[option('wood','Деревянный кубик'),option('silver','Серебряный кубик')] }); break;
    case '48': phase = notice('Образец предупреждения: ручное применение будет заблокировано после авторитетного ответа.'); break;
    case '49': phase = decision('Выбери предоставленный игровой кубик. Экран не проводит розыгрыш.', 'Подтвердить выбор кубика', 'В настоящем событии ставка и результат фиксируются сервером; в QA они не меняются.',
      { legend:'Демонстрационные варианты', role:'choice', options:[option('wood','Деревянный кубик'),option('bronze','Бронзовый кубик')] }); break;
    case '50': phase = decision('Выбери соперника из допустимых. Согласие второго игрока обязательно.', 'Отправить предложение',
      'Предложение не меняет позиции само по себе.', { legend:'Примеры целей', role:'target',
        options:[option('north','Игрок А · 3 клетки'),option('south','Игрок Б · 7 клеток'),option('out','Игрок В','9 клеток','Вне разрешённой дистанции')] }); break;
    case '51': phase = notice('Только образец чтения результата. На карте работает существующий серверный расчёт.'); break;
    case '52': phase = {kind:'maze', prompt:'Макет поля и управления. Движение фишки показывает получение новой проекции; результат не начисляется.',
      width:6, height:6, tiles:mazeTiles, actor:0, lives:2, deadline:previewStartedAt === undefined ? undefined : new Date(previewStartedAt + WINTER_EVENT_RULES.iceMaze.durationMs).toISOString(), commands:{right:moveRight}}; break;
    case '53': phase = decision('Выбери второго игрока из выданного списка.', 'Подтвердить адресата',
      'Клубный пак и серебряный кубик распределяет сервер. Здесь выдачи нет.', { legend:'Примеры адресатов', role:'target',
        options:[option('north','Игрок А'),option('south','Игрок Б')] }); break;
    case '54': phase = notice('Только образец квитанции. На карте списание уровня по-прежнему определяет сервер.'); break;
  }
  if (scenario === 'empty' && phase.kind === 'decision' && phase.selection) {
    phase = { ...phase, selection: { ...phase.selection, options: [] } };
  }
  if (scenario === 'empty' && (phase.kind === 'notice' || phase.kind === 'maze' || (phase.kind === 'decision' && !phase.selection))) {
    phase = { kind:'unavailable', title:'Нет доступного действия', text:'Макет пустого серверного состояния. Никаких изменений не сделано.', retry:refresh };
  }
  return { source:'local-preview', eventId:`mechanic-sample:${sampleId}`, mechanic:code, revision:0, phase };
}

function advancePreview(view: MechanicSnapshot, command: string): MechanicSnapshot['phase'] {
  if (command === decline.token) return {
    kind:'receipt', tone:'neutral', title:'Отказ · образец', text:'Тестовая сцена закрывает предложение. Позиция и ресурсы не менялись.',
  };
  if (view.phase.kind === 'maze' && view.phase.actor === 0) return { ...view.phase,
    actor:1, commands:{right:moveRight},
  };
  if (view.phase.kind === 'maze' && view.phase.actor === 1) return { ...view.phase,
    actor:2, commands:{down:moveDown},
  };
  if (view.phase.kind === 'maze') return {
    kind:'receipt', tone:'neutral', title:'Поле · образец результата',
    text:'Проверено переключение клеток. Лимит, победа, поражение и награда не вычислялись.',
  };
  if (view.phase.kind !== 'waiting' && ['42','47','50'].includes(view.mechanic)) {
    const title = view.mechanic === '42' ? 'Ожидание раунда' : view.mechanic === '47' ? 'Вклад · экран ожидания' : 'Ожидание согласия';
    return { kind:'waiting', title, text:'Это макет ожидания. У другого игрока ничего не запрошено, ресурсы не списаны.',
      until:view.mechanic === '47' ? new Date(Date.now() + WINTER_EVENT_RULES.bank.termMs).toISOString() : undefined, refresh };
  }
  if (view.mechanic === '40') return { kind:'waiting', title:'Пул подарков не определён', text:'Нет утверждённого состава. Серверный результат не имитируется.', refresh };
  return {
    kind:'receipt', tone:'neutral', title:'Образец квитанции',
    text:'Демонстрация завершена. Ни один кубик, предмет, счёт, ход или право владения не изменились.',
    facts:[{label:'Событие', value:WINTER_MECHANIC_PRESENTATION[view.mechanic].title},{label:'Игровой результат',value:'Не рассчитан'}],
    notice:{ audience:'viewer', title:'Личное уведомление · QA', text:'Так выглядит сообщение после обработки события. Это не уведомление игроку или сопернику.' },
  };
}

/** Only imported by the guarded page. The preview has no network or persistent storage. */
export function createWinterMechanicPreviewTransport(initial: MechanicSnapshot, scenario: PreviewScenario): MechanicTransport {
  let view = initial;
  return async (intent, signal) => {
    if (signal.aborted || view.source !== 'local-preview' || intent.eventId !== view.eventId || intent.mechanic !== view.mechanic ||
      intent.revision !== view.revision || !mechanicIntent(view, intent.command, intent.option)) throw new Error('incompatible preview command');
    await new Promise<void>((resolve, reject) => {
      const onAbort = () => { window.clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')); };
      const timer = window.setTimeout(() => { signal.removeEventListener('abort', onAbort); resolve(); }, 330);
      signal.addEventListener('abort', onAbort, { once:true });
    });
    if (signal.aborted || intent.revision !== view.revision) throw new Error('stale preview command');
    if (scenario === 'offline') throw new Error('preview offline');
    const phase: MechanicSnapshot['phase'] = scenario === 'denied' ? {
      kind:'unavailable', title:'Запрос отклонён · образец', text:'Причину будущий сервер определит сам. Демонстрация ничего не применила.',
    } : advancePreview(view, intent.command);
    view = { ...view, phase, revision:view.revision + 1 };
    return view;
  };
}
