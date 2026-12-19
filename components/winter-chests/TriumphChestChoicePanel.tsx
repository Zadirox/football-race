'use client';

import { useMemo, useState } from 'react';

type Collection = 'national' | 'club';

export type TriumphFamilyOption = {
  family: string;
  label: string;
  available: boolean;
  reasonCode?: string;
  reason?: string | null;
  requiresCollectionChoice?: boolean;
  allowedCollections?: Collection[];
};

type Props = {
  chestId: string;
  chestLevelLabel: string;
  options: TriumphFamilyOption[];
  pending: boolean;
  draftCards: any[] | null;
  draftPick: string[];
  onDraftPickChange: (ids: string[]) => void;
  caseCollections: Collection[] | null;
  onSelect: (family: string, collection?: Collection | null) => void;
  onConfirmDraft: () => void;
  onResolveCaseCollection: (collection: Collection) => void;
  onClose: () => void;
};

const FAMILY_META: Record<string, { desc: string; icon: string }> = {
  promotion_pack: { icon: '🃏', desc: 'Пак карт выбранной коллекции. Карты сразу сохраняются в коллекцию (без автоскрытия).' },
  tactical_set: { icon: '🎯', desc: 'Набор тактических предметов для зимней карты. Если слот занят, предметы уйдут в очередь доставки.' },
  scout_draft: { icon: '🔭', desc: 'Разведка: откройте предложения и выберите нужные карты из доступных вариантов.' },
  mystery_case: { icon: '🧰', desc: 'Таинственный кейс с редким исходом. Содержимое определяется сервером по правилам награды.' },
  individuality_set: { icon: '🎭', desc: 'Набор индивидуальности: косметические предметы по правилам редкости для этого уровня сундука.' },
  racer_pack: { icon: '🎲', desc: 'Гоночный набор кубиков. Кубики сразу добавляются в ваш инвентарь.' },
};

function familyDesc(family: string) {
  return FAMILY_META[family]?.desc ?? 'Награда из триумфального сундука.';
}
function familyIcon(family: string) {
  return FAMILY_META[family]?.icon ?? '🎁';
}

export function TriumphChestChoicePanel(props: Props) {
  const [chosen, setChosen] = useState<string | null>(null);
  const [chosenCollection, setChosenCollection] = useState<Collection | null>(null);
  const chosenOpt = useMemo(() => props.options.find((o) => o.family === chosen) ?? null, [props.options, chosen]);

  const canConfirm = !!chosenOpt && chosenOpt.available && !props.pending && (
    !chosenOpt.requiresCollectionChoice || !!chosenCollection
  );

  return (
    <div style={{ marginTop: 16, padding: 16, borderRadius: 14, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.12)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 12, opacity: 0.72, letterSpacing: 0.4 }}>Выбор награды</div>
          <div style={{ fontWeight: 700, fontSize: 20, marginTop: 2 }}>Выберите 1 награду из 6</div>
          <div style={{ fontSize: 13, opacity: 0.8, marginTop: 4 }}>Уровень сундука: {props.chestLevelLabel}. Награда выдаётся только после подтверждения.</div>
        </div>
        <button className="btn btn--sm btn--ghost" disabled={props.pending} onClick={props.onClose}>Закрыть</button>
      </div>

      {!props.draftCards && !props.caseCollections && (
        <div style={{ display: 'grid', gap: 10, marginTop: 14 }}>
          {props.options.map((opt) => {
            const active = chosen === opt.family;
            const allowed = (opt.allowedCollections ?? ['national', 'club']) as Collection[];
            return (
              <div key={opt.family} style={{
                padding: 12, borderRadius: 12,
                border: active ? '1px solid rgba(255,220,140,0.7)' : '1px solid rgba(255,255,255,0.1)',
                background: active ? 'rgba(255,220,140,0.08)' : 'rgba(0,0,0,0.14)',
                opacity: opt.available ? 1 : 0.72,
              }}>
                <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', minWidth: 0, flex: '1 1 260px' }}>
                    <div style={{ fontSize: 24, lineHeight: 1 }} aria-hidden="true">{familyIcon(opt.family)}</div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700 }}>{opt.label}</div>
                      <div style={{ fontSize: 12, opacity: 0.8, marginTop: 4, lineHeight: 1.45 }}>{familyDesc(opt.family)}</div>
                      <div style={{ fontSize: 12, marginTop: 6, color: opt.available ? '#a7e7b8' : '#ffcf99' }}>
                        {opt.available ? 'Доступно' : `Недоступно: ${opt.reason ?? 'условия не выполнены'}`}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    {opt.requiresCollectionChoice && opt.available && active && (
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {allowed.includes('national') && (
                          <button type="button" className={`btn btn--sm ${chosenCollection === 'national' ? 'btn--primary' : 'btn--ghost'}`} disabled={props.pending} onClick={() => setChosenCollection('national')}>Национальная</button>
                        )}
                        {allowed.includes('club') && (
                          <button type="button" className={`btn btn--sm ${chosenCollection === 'club' ? 'btn--primary' : 'btn--ghost'}`} disabled={props.pending} onClick={() => setChosenCollection('club')}>Клубная</button>
                        )}
                      </div>
                    )}
                    <button
                      type="button"
                      className={`btn btn--sm ${active ? 'btn--primary' : 'btn--ghost'}`}
                      disabled={!opt.available || props.pending}
                      onClick={() => { setChosen(opt.family); if (!opt.requiresCollectionChoice) setChosenCollection(null); else if (chosen !== opt.family) setChosenCollection(null); }}
                    >
                      {active ? 'Выбрано' : 'Выбрать'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!props.draftCards && !props.caseCollections && (
        <div style={{ marginTop: 14, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn--primary"
            disabled={!canConfirm}
            onClick={() => {
              if (!chosenOpt) return;
              props.onSelect(chosenOpt.family, chosenOpt.requiresCollectionChoice ? chosenCollection : null);
            }}
          >
            {props.pending ? 'Подтверждаем…' : 'Подтвердить выбор'}
          </button>
          <div style={{ fontSize: 12, opacity: 0.75 }}>
            {chosenOpt ? (chosenOpt.requiresCollectionChoice && !chosenCollection ? 'Сначала выберите коллекцию.' : `Выбрано: ${chosenOpt.label}.`) : 'Сначала выберите награду.'}
          </div>
        </div>
      )}

      {props.draftCards && (
        <div style={{ marginTop: 14 }}>
          <div style={{ fontWeight: 700, marginBottom: 6 }}>Разведывательный драфт — выберите карты</div>
          <div style={{ fontSize: 12, opacity: 0.8, marginBottom: 8 }}>Отметьте нужные карты, затем подтвердите выбор. Награда будет выдана только после подтверждения.</div>
          <div style={{ display: 'grid', gap: 8 }}>
            {props.draftCards.map((card: any) => {
              const id = card.cardId ?? card.id;
              const checked = props.draftPick.includes(id);
              return (
                <label key={id} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '8px 10px', borderRadius: 10, border: checked ? '1px solid rgba(255,220,140,0.6)' : '1px solid rgba(255,255,255,0.08)', background: checked ? 'rgba(255,220,140,0.06)' : 'transparent', cursor: 'pointer' }}>
                  <input type="checkbox" checked={checked} onChange={(e) => {
                    props.onDraftPickChange(e.target.checked ? [...props.draftPick, id].slice(0, 2) : props.draftPick.filter((x) => x !== id));
                  }} />
                  <span style={{ fontSize: 13 }}>{card.name ?? card.title ?? id} {card.rarity ? <span style={{ opacity: 0.7 }}>({card.rarity})</span> : null}</span>
                </label>
              );
            })}
          </div>
          <div style={{ marginTop: 10, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <button className="btn btn--sm btn--primary" disabled={props.pending || props.draftPick.length === 0} onClick={props.onConfirmDraft}>Подтвердить выбор карт</button>
            <div style={{ fontSize: 12, opacity: 0.75 }}>Выбрано: {props.draftPick.length}</div>
          </div>
        </div>
      )}

      {props.caseCollections && (
        <div style={{ marginTop: 14 }}>
          <div style={{ fontWeight: 700, marginBottom: 6 }}>Таинственный кейс — выберите коллекцию</div>
          <div style={{ fontSize: 12, opacity: 0.8, marginBottom: 8 }}>Выберите коллекцию для вскрытия кейса. Результат определит сервер по правилам награды.</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {props.caseCollections.includes('national') && <button className="btn btn--sm btn--primary" disabled={props.pending} onClick={() => props.onResolveCaseCollection('national')}>Национальная коллекция</button>}
            {props.caseCollections.includes('club') && <button className="btn btn--sm btn--primary" disabled={props.pending} onClick={() => props.onResolveCaseCollection('club')}>Клубная коллекция</button>}
          </div>
        </div>
      )}
    </div>
  );
}
