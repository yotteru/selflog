import { useCallback, useEffect, useState } from 'react';
import {
  addTarget,
  clearLocalData,
  archivePresets,
  deletePreset,
  deletePresets,
  renamePresetGroup,
  setPresetsGroup,
  geminiUsageToday,
  issueWidgetToken,
  listPresets,
  listTargets,
  reorder,
  revokeWidgetToken,
  savePreset,
  saveTarget,
  widgetTokenStatus,
  widgetUrl,
  type PresetRow,
  type Target,
  type WidgetTokenStatus,
} from '../lib/api';
import { presetSub, KIND_TAG, PERIOD_WORD, withUnit } from '../lib/display';
import { queue } from '../lib/queueInstance';
import { move, renumber } from '../lib/reorder';
import { groupSections, isStale, matchPreset, presetGroups, readOpenGroups, sortPresets, usageText, writeOpenGroups, STALE_DAYS, type PresetSort } from '../lib/presets';
import type { Period, SummaryItem } from '../lib/types';
import { EntryForm, type FieldTarget } from '../components/EntryForm';
import { supabase } from '../lib/supabase';
import { Sheet } from '../components/Sheet';

const KEYED: Record<string, string> = { kcal: 'カロリー', p: 'タンパク質', f: '脂質', c: '炭水化物', money: '使えるお金' };

function when(iso: string | null | undefined) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

const asField = (t: Target): FieldTarget => ({ target_id: t.id, key: t.key, name: t.name, unit: t.unit });
const asSummary = (t: Target) => ({ target_id: t.id, key: t.key, unit: t.unit }) as SummaryItem;

function UpDown({ onUp, onDown, first, last, label }: { onUp: () => void; onDown: () => void; first: boolean; last: boolean; label: string }) {
  return (
    <span className="updown">
      <button type="button" onClick={onUp} disabled={first} aria-label={`${label}を上へ`}>
        ↑
      </button>
      <button type="button" onClick={onDown} disabled={last} aria-label={`${label}を下へ`}>
        ↓
      </button>
    </span>
  );
}

// ---------------------------------------------------------------------------
// ターゲット（§3.2, §5.4）
// ---------------------------------------------------------------------------

const PERIOD_HINT: Record<Period, string> = {
  day: '毎朝4:00に目標の量に戻ります。',
  week: '月曜の朝4:00に戻ります。その週のあいだ、残りが減っていきます（ホームに「今週の残り」と「今日の量」を出します）。',
  month: '毎月1日の朝4:00に戻ります。その月のあいだ、残りが減っていきます。',
};

function TargetSheet({ target, nextSort, onSaved, onClose }: { target: Target | null; nextSort: number; onSaved: () => void; onClose: () => void }) {
  const [name, setName] = useState(target?.name ?? '');
  const [unit, setUnit] = useState(target?.unit ?? '');
  const [kind, setKind] = useState<'reach' | 'cap'>(target?.kind ?? 'cap');
  const [period, setPeriod] = useState<Period>(target?.period ?? 'day');
  const [goal, setGoal] = useState(target ? String(target.daily_goal) : '');
  const [holidayGoal, setHolidayGoal] = useState(target?.holiday_goal == null ? '' : String(target.holiday_goal));
  const [active, setActive] = useState(target?.active ?? true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const keyed = Boolean(target?.key);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const g = Number(goal);
    if (!name.trim()) return setError('名前を入れてください');
    if (goal === '' || !Number.isFinite(g) || g < 0) return setError('目標は0以上の数で入れてください');
    const hg = holidayGoal.trim() === '' || period !== 'day' ? null : Number(holidayGoal);
    if (hg != null && (!Number.isFinite(hg) || hg < 0)) return setError('休日の目標は0以上の数で入れてください（同じなら空欄）');
    if (unit.length > 10) return setError('単位は10文字までです');
    setBusy(true);
    try {
      if (target) {
        await saveTarget({ id: target.id, name: name.trim(), unit: unit.trim(), kind, daily_goal: g, holiday_goal: hg, period, active });
      } else {
        await addTarget({ name: name.trim(), unit: unit.trim(), kind, daily_goal: g, holiday_goal: hg, period, sort: nextSort });
      }
      onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Sheet title={target ? 'ターゲットを直す' : 'ターゲットを追加'} onClose={onClose}>
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <label className="field">
          名前
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        </label>
        <div className="field">
          目標の期間
          <div className="seg" role="group" aria-label="目標の期間">
            {(['day', 'week', 'month'] as const).map((p) => (
              <button key={p} type="button" aria-pressed={period === p} onClick={() => setPeriod(p)} style={{ flex: 1 }}>
                {PERIOD_WORD[p].label}
              </button>
            ))}
          </div>
        </div>
        <p className="hint">{PERIOD_HINT[period]}</p>
        <div className={`grid-fields ${period === 'day' ? '' : 'two'}`}>
          <label className="field">
            {PERIOD_WORD[period].label}の目標
            <input type="number" inputMode="decimal" min="0" step="any" value={goal} onChange={(e) => setGoal(e.target.value)} />
          </label>
          {period === 'day' && (
            <label className="field">
              休日の目標
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={holidayGoal}
                placeholder={goal || '平日と同じ'}
                onChange={(e) => setHolidayGoal(e.target.value)}
              />
            </label>
          )}
          <label className="field">
            単位
            <input value={unit} onChange={(e) => setUnit(e.target.value)} maxLength={10} disabled={keyed} />
          </label>
        </div>
        {period === 'day' && (
          <>
            <p className="hint">休日の目標は土日祝の目標。空欄なら平日と同じ。</p>
            <p className="hint">有給や休日出勤の日は、ホームの日付の横の「平日／休日」をタップして切り替えられます。</p>
          </>
        )}
        <div className="field">
          種類
          <div className="seg" role="group" aria-label="種類">
            <button type="button" aria-pressed={kind === 'cap'} onClick={() => setKind('cap')} style={{ flex: 1 }}>
              上限（超えないようにする）
            </button>
            <button type="button" aria-pressed={kind === 'reach'} onClick={() => setKind('reach')} style={{ flex: 1 }}>
              到達（届かせる）
            </button>
          </div>
        </div>
        {target && (
          <label className="check">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
            使う（外すと今日から表示しない。過去の日はそのまま）
          </label>
        )}
        {keyed && <p className="hint">「{target!.name || KEYED[target!.key!]}」は写真の読み取りや節約の計算で使うので、単位は変えられません。</p>}
        <p className="hint">目標や期間を変えると今日から反映されます。過去の日の目標は変わりません。</p>
        {error && <div className="error" role="alert">{error}</div>}
        <button className="primary" disabled={busy}>
          保存する
        </button>
      </form>
    </Sheet>
  );
}

function TargetsSection({ onChanged }: { onChanged: () => void }) {
  const [targets, setTargets] = useState<Target[] | null>(null);
  const [editing, setEditing] = useState<Target | 'new' | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setTargets(await listTargets());
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => void load(), [load]);

  async function moveRow(i: number, dir: -1 | 1) {
    if (!targets) return;
    const next = renumber(move(targets, i, dir));
    const before = targets;
    setTargets(next);
    try {
      await reorder('targets', next, before);
      onChanged();
    } catch (e) {
      setError((e as Error).message);
      setTargets(before);
    }
  }

  return (
    <section className="card settings-section" aria-labelledby="sec-targets">
      <h2 id="sec-targets">ターゲット</h2>
      {error && <div className="error">{error}</div>}
      {!targets ? (
        <div className="notice">読み込み中…</div>
      ) : (
        <ul className="settings-list">
          {targets.map((t, i) => (
            <li key={t.id} className={t.active ? '' : 'inactive'}>
              <button type="button" className="row-main" onClick={() => setEditing(t)}>
                <span className="title-row">
                  <span className="name">{t.name}</span>
                  <span className="tag">{KIND_TAG[t.kind]}</span>
                  {!t.active && <span className="tag">使っていない</span>}
                </span>
                <span className="meta">
                  {PERIOD_WORD[t.period].label} {withUnit(t, t.daily_goal)}
                  {t.period === 'day' && t.holiday_goal != null && `（休日 ${withUnit(t, t.holiday_goal)}）`}
                </span>
              </button>
              <UpDown label={t.name} first={i === 0} last={i === targets.length - 1} onUp={() => moveRow(i, -1)} onDown={() => moveRow(i, 1)} />
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="secondary" onClick={() => setEditing('new')} disabled={!targets}>
        ＋ ターゲットを追加
      </button>
      {editing && (
        <TargetSheet
          target={editing === 'new' ? null : editing}
          nextSort={Math.max(0, ...(targets ?? []).map((t) => t.sort)) + 10}
          onSaved={() => {
            void load();
            onChanged();
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// プリセット（§5.4）
// ---------------------------------------------------------------------------

/**
 * プリセットのグループを選ぶ：「なし」・今あるグループ・「＋ 新しいグループ…」（選んだら名前を入れる欄が出る）
 */
function GroupPicker({ value, groups, onChange }: { value: string; groups: string[]; onChange: (g: string) => void }) {
  const [typing, setTyping] = useState(false);
  const known = !value || groups.includes(value);
  return (
    <div className="field">
      グループ
      <select
        className="money-select"
        aria-label="グループ"
        value={typing || !known ? '__new__' : value}
        onChange={(e) => {
          const v = e.target.value;
          if (v === '__new__') {
            setTyping(true);
            onChange('');
          } else {
            setTyping(false);
            onChange(v);
          }
        }}
      >
        <option value="">なし</option>
        {groups.map((g) => (
          <option key={g} value={g}>
            {g}
          </option>
        ))}
        <option value="__new__">＋ 新しいグループ…</option>
      </select>
      {(typing || !known) && (
        <input aria-label="新しいグループの名前" value={value} maxLength={20} placeholder="例：コンビニ・外食・飲み物" onChange={(e) => onChange(e.target.value)} autoFocus />
      )}
    </div>
  );
}

type PresetView = 'all' | 'stale' | 'archived';
const SORT_WORD: Record<PresetSort, string> = { use: 'よく使う順', recent: '最近使った順', name: '名前順' };

/**
 * プリセットの整理（§5.5）：探す・並び順（よく使う順・最近使った順・名前順）・
 * しばらく使っていないもの（30日以上）・しまったもの。まとめてしまう／戻す／削除。グループ。
 * 07_presets_organize.sql を流す前は、探す・並び順・削除だけ。
 */
function PresetsSection() {
  const [presets, setPresets] = useState<PresetRow[] | null>(null);
  const [organize, setOrganize] = useState(true);
  const [organizeDetail, setOrganizeDetail] = useState('');
  const [targets, setTargets] = useState<Target[]>([]);
  const [editing, setEditing] = useState<PresetRow | null>(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<PresetSort>('use');
  const [view, setView] = useState<PresetView>('all');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  // 「すべて」で選ぶとき（まとめてグループに入れる・しまう・削除）
  const [choosing, setChoosing] = useState(false);
  // 「すべて」はグループごとに折りたたむ（開いているグループはこの端末に覚える）
  const [openGroups, setOpenGroups] = useState<string[]>(() => readOpenGroups('settings'));
  const toggleGroup = (key: string, isOpen: boolean) => {
    const next = isOpen ? [...openGroups.filter((k) => k !== key), key] : openGroups.filter((k) => k !== key);
    setOpenGroups(next);
    writeOpenGroups('settings', next);
  };
  const [busy, setBusy] = useState(false);
  // 直しているプリセットのグループ・しまうか
  const [group, setGroup] = useState('');
  const [archived, setArchived] = useState(false);

  const load = useCallback(async () => {
    try {
      const [p, t] = await Promise.all([listPresets(), listTargets()]);
      setPresets(p.rows);
      setOrganize(p.organize);
      setOrganizeDetail(p.detail ?? '');
      setTargets(t);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => void load(), [load]);

  const active = targets.filter((t) => t.active);
  const summaryItems = targets.map(asSummary);
  const now = Date.now();
  const all = presets ?? [];
  const inView = all.filter((p) => (view === 'archived' ? p.archived : !p.archived && (view === 'all' || isStale(p, now))));
  const shown = sortPresets(inView.filter((p) => matchPreset(p, query)), sortBy);
  const groups = presetGroups(all);
  const counts = { stale: all.filter((p) => !p.archived && isStale(p, now)).length, archived: all.filter((p) => p.archived).length };
  const selecting = view !== 'all' || choosing;
  const pickedIds = shown.filter((p) => picked.has(p.id)).map((p) => p.id);

  function changeView(v: PresetView) {
    setView(v);
    setChoosing(false);
    setPicked(new Set());
  }

  /** 選んだプリセットをまとめてグループに入れる（空文字なら外す） */
  async function bulkGroup(g: string) {
    if (pickedIds.length === 0) return;
    setBusy(true);
    try {
      await setPresetsGroup(pickedIds, g);
      setPicked(new Set());
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function renameGroup(from: string) {
    const to = window.prompt(`グループ「${from}」の新しい名前（20文字まで）`, from)?.trim();
    if (to == null || to === '' || to === from) return;
    if (to.length > 20) return setError('グループの名前は20文字までです');
    try {
      await renamePresetGroup(from, to);
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function removeGroup(from: string) {
    if (!window.confirm(`グループ「${from}」を外しますか？\nプリセットは消えません（グループなしになります）。`)) return;
    try {
      await renamePresetGroup(from, '');
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function togglePick(id: string) {
    const next = new Set(picked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setPicked(next);
  }

  async function bulk(kind: 'archive' | 'restore' | 'delete') {
    if (pickedIds.length === 0) return;
    const n = pickedIds.length;
    const msg =
      kind === 'delete'
        ? `選んだ ${n} 件のプリセットを削除しますか？\nこれまでの記録は消えません。削除すると元に戻せません。`
        : kind === 'archive'
          ? `選んだ ${n} 件のプリセットをしまいますか？\n＋の一覧に出なくなります（設定の「しまったもの」から戻せます）。`
          : `選んだ ${n} 件のプリセットを戻しますか？`;
    if (!window.confirm(msg)) return;
    setBusy(true);
    try {
      if (kind === 'delete') await deletePresets(pickedIds);
      else await archivePresets(pickedIds, kind === 'archive');
      setPicked(new Set());
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(p: PresetRow) {
    if (!window.confirm(`プリセット「${p.label}」を削除しますか？\nこれまでの記録は消えません。`)) return;
    try {
      await deletePreset(p.id);
      setEditing(null);
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function openEdit(p: PresetRow) {
    setGroup(p.group_name);
    setArchived(p.archived);
    setEditing(p);
  }

  return (
    <section className="card settings-section" aria-labelledby="sec-presets">
      <h2 id="sec-presets">プリセット</h2>
      <p className="hint">＋の「すべてのプリセット」は、よく使う順（直近60日の回数）。しまったものは出ません。</p>
      {!organize && (
        <p className="hint strong">
          「しまう」「グループ」「最後に使った日」は、DB の準備（supabase/sql/07_presets_organize.sql）のあとに使えます。
          {organizeDetail && <span className="detail">（詳細：{organizeDetail}）</span>}
        </p>
      )}
      {error && <div className="error">{error}</div>}
      {!presets ? (
        <div className="notice">読み込み中…</div>
      ) : all.length === 0 ? (
        <div className="notice">まだありません。記録するときに「プリセットに保存」で作れます。</div>
      ) : (
        <>
          {organize && (
            <div className="seg small" role="group" aria-label="表示">
              <button type="button" aria-pressed={view === 'all'} onClick={() => changeView('all')} style={{ flex: 1 }}>
                すべて
              </button>
              <button type="button" aria-pressed={view === 'stale'} onClick={() => changeView('stale')} style={{ flex: 1 }}>
                {STALE_DAYS}日未使用（{counts.stale}）
              </button>
              <button type="button" aria-pressed={view === 'archived'} onClick={() => changeView('archived')} style={{ flex: 1 }}>
                しまった（{counts.archived}）
              </button>
            </div>
          )}
          <div className="preset-tools">
            <input className="preset-filter" aria-label="プリセットを探す" placeholder="名前・グループで探す" value={query} onChange={(e) => setQuery(e.target.value)} />
            <select className="money-select" aria-label="並び順" value={sortBy} onChange={(e) => setSortBy(e.target.value as PresetSort)}>
              {(Object.keys(SORT_WORD) as PresetSort[]).map((k) => (
                <option key={k} value={k}>
                  {SORT_WORD[k]}
                </option>
              ))}
            </select>
          </div>
          {organize && view === 'all' && shown.length > 0 && (
            <button type="button" className="link-btn" style={{ alignSelf: 'flex-start' }} onClick={() => { setChoosing(!choosing); setPicked(new Set()); }}>
              {choosing ? '選ぶのを終える' : '選んでまとめて整理する（グループ・しまう・削除）'}
            </button>
          )}
          {selecting && shown.length > 0 && (
            <div className="row-between">
              <button
                type="button"
                className="link-btn"
                onClick={() => setPicked(pickedIds.length === shown.length ? new Set() : new Set(shown.map((p) => p.id)))}
              >
                {pickedIds.length === shown.length ? '選択をすべて外す' : 'すべて選ぶ'}
              </button>
              <span className="hint">{pickedIds.length} 件を選択中</span>
            </div>
          )}
          {shown.length === 0 ? (
            <div className="notice">{query ? `「${query}」のプリセットはありません。` : view === 'stale' ? `${STALE_DAYS}日以上使っていないプリセットはありません。` : view === 'archived' ? 'しまったプリセットはありません。' : 'ありません。'}</div>
          ) : (
            (() => {
              const renderRow = (p: PresetRow) => (
                <li key={p.id} className={p.archived ? 'inactive' : ''}>
                  {selecting && (
                    <input type="checkbox" className="pick" aria-label={`${p.label}を選ぶ`} checked={picked.has(p.id)} onChange={() => togglePick(p.id)} />
                  )}
                  <button type="button" className="row-main" onClick={() => openEdit(p)}>
                    <span className="title-row">
                      <span className="name">{p.label}</span>
                      {p.group_name && <span className="tag">{p.group_name}</span>}
                    </span>
                    <span className="meta">
                      {presetSub(p.amounts, summaryItems)}
                      {organize && ` · ${usageText(p)}`}
                    </span>
                  </button>
                </li>
              );
              // 「すべて」でグループがあり、探していないときは、グループごとに折りたたむ
              if (view !== 'all' || groups.length === 0 || query.trim()) return <ul className="settings-list">{shown.map(renderRow)}</ul>;
              return (
                <div className="preset-groups">
                  {groupSections(shown).map((sec) => {
                    const key = sec.name || '__none__';
                    return (
                      <details key={key} className="preset-group" open={openGroups.includes(key)} onToggle={(e) => toggleGroup(key, (e.target as HTMLDetailsElement).open)}>
                        <summary className="preset-group-head">
                          {sec.name || 'グループなし'}
                          <span className="count">{sec.rows.length}</span>
                        </summary>
                        <ul className="settings-list">{sec.rows.map(renderRow)}</ul>
                      </details>
                    );
                  })}
                </div>
              );
            })()
          )}
          {selecting && view === 'all' && (
            <div className="bulk-actions wrap">
              <select
                className="money-select"
                aria-label="まとめてグループに入れる"
                value=""
                disabled={busy || pickedIds.length === 0}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === '__new__') {
                    const g = window.prompt('新しいグループの名前（20文字まで）')?.trim();
                    if (g) void bulkGroup(g.slice(0, 20));
                  } else if (v === '__none__') void bulkGroup('');
                  else if (v) void bulkGroup(v);
                }}
              >
                <option value="">グループに入れる…</option>
                {groups.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
                <option value="__new__">＋ 新しいグループ…</option>
                <option value="__none__">グループを外す</option>
              </select>
              <button type="button" className="secondary" disabled={busy || pickedIds.length === 0} onClick={() => bulk('archive')}>
                しまう
              </button>
              <button type="button" className="secondary danger" disabled={busy || pickedIds.length === 0} onClick={() => bulk('delete')}>
                削除
              </button>
            </div>
          )}
          {selecting && view !== 'all' && (
            <div className="bulk-actions">
              {view === 'stale' ? (
                <button type="button" className="secondary" disabled={busy || pickedIds.length === 0} onClick={() => bulk('archive')}>
                  まとめてしまう
                </button>
              ) : (
                <button type="button" className="secondary" disabled={busy || pickedIds.length === 0} onClick={() => bulk('restore')}>
                  まとめて戻す
                </button>
              )}
              <button type="button" className="secondary danger" disabled={busy || pickedIds.length === 0} onClick={() => bulk('delete')}>
                まとめて削除
              </button>
            </div>
          )}
        </>
      )}
      {organize && groups.length > 0 && (
        <details className="group-manage">
          <summary>グループ（{groups.length}）：名前を変える・外す</summary>
          <ul className="settings-list">
            {groups.map((g) => (
              <li key={g}>
                <span className="row-main static">
                  <span className="name">{g}</span>
                  <span className="meta">{all.filter((p) => p.group_name === g).length} 件</span>
                </span>
                <button type="button" className="link-btn" onClick={() => renameGroup(g)}>
                  名前を変える
                </button>
                <button type="button" className="link-btn danger" onClick={() => removeGroup(g)}>
                  外す
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
      {editing && (
        <EntryForm
          items={active.map(asField)}
          initial={{ label: editing.label, values: editing.amounts }}
          title="プリセットを直す"
          submitLabel="保存する"
          requireLabel
          extra={
            organize && (
              <>
                <GroupPicker value={group} groups={groups} onChange={setGroup} />
                <label className="check">
                  <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} />
                  しまう（＋の一覧に出さない。消さずに残す）
                </label>
              </>
            )
          }
          onSubmit={async (r) => {
            // 使っていないターゲットの値は、画面に出していないのでそのまま残す
            const kept = Object.fromEntries(Object.entries(editing.amounts).filter(([id]) => !active.some((t) => t.id === id)));
            await savePreset({
              id: editing.id,
              label: r.label,
              amounts: { ...kept, ...r.values },
              ...(organize ? { group_name: group.trim(), archived } : {}),
            });
            await load();
          }}
          onDelete={() => remove(editing)}
          deleteLabel="このプリセットを削除する"
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// ウィジェット用トークン（§7）
// ---------------------------------------------------------------------------

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function WidgetSection() {
  const [status, setStatus] = useState<WidgetTokenStatus | null | undefined>(undefined);
  // 発行したトークンは、この画面を開いているあいだだけメモリに持つ（端末にも保存しない）
  const [token, setToken] = useState('');
  const [copied, setCopied] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setStatus(await widgetTokenStatus());
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void load();
    return () => setToken('');
  }, [load]);

  async function issue() {
    const again = Boolean(status);
    if (again && !window.confirm('トークンを再発行しますか？\nいまのトークンは使えなくなるので、Scriptable の設定も新しいトークンに変えてください。')) return;
    setBusy(true);
    setError('');
    try {
      setToken(await issueWidgetToken());
      setCopied('');
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function revoke() {
    if (!window.confirm('トークンを無効にしますか？\nウィジェットに残量が出なくなります。')) return;
    setBusy(true);
    try {
      await revokeWidgetToken();
      setToken('');
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const url = widgetUrl();

  return (
    <section className="card settings-section" aria-labelledby="sec-widget">
      <h2 id="sec-widget">ウィジェット</h2>
      {status === undefined ? (
        <div className="notice">読み込み中…</div>
      ) : status ? (
        <p className="hint">
          トークン発行：{when(status.issued_at)} ／ 最後に使われた：{when(status.last_used_at)}
        </p>
      ) : (
        <p className="hint">トークンはまだありません。</p>
      )}

      {token && (
        <div className="token-box" role="status">
          <p className="hint strong">新しいトークン（この画面を閉じると二度と表示されません）</p>
          <code>{token}</code>
          <button type="button" className="secondary" onClick={async () => setCopied((await copy(token)) ? 'token' : 'fail')}>
            {copied === 'token' ? 'コピーしました' : 'トークンをコピー'}
          </button>
          <p className="hint">Scriptable の「URLとトークンを設定」に貼り付けてください。メモやチャットには貼らないでください。</p>
        </div>
      )}
      {copied === 'fail' && <div className="error">コピーできませんでした。長押しで選んでコピーしてください。</div>}

      <div className="field">
        ウィジェットの URL
        <code className="url">{url}</code>
        <button type="button" className="link-btn" style={{ alignSelf: 'flex-start' }} onClick={async () => setCopied((await copy(url)) ? 'url' : 'fail')}>
          {copied === 'url' ? 'コピーしました' : 'URLをコピー'}
        </button>
      </div>

      {error && <div className="error">{error}</div>}
      <button type="button" className="secondary" onClick={issue} disabled={busy || status === undefined}>
        {status ? 'トークンを再発行' : 'トークンを発行'}
      </button>
      {status && (
        <button type="button" className="link-btn danger" onClick={revoke} disabled={busy}>
          トークンを無効にする
        </button>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// 写真の読み取り・アカウント
// ---------------------------------------------------------------------------

function UsageSection() {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    void geminiUsageToday().then(setN);
  }, []);
  return (
    <section className="card settings-section" aria-labelledby="sec-usage">
      <h2 id="sec-usage">写真の読み取り</h2>
      <p className="hint">
        今日の読み取り回数：{n == null ? '—' : `${n}回`}（1日の上限はEdge Functionの設定。日付は太平洋時間の0時＝日本時間16〜17時に切り替わります）
      </p>
    </section>
  );
}

/** パスワードを変える（今のパスワードは聞かない）。シートを使わず、設定画面の中で入れる */
function PasswordSection() {
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setDone(false);
    if (pw.length < 12) return setError('12文字以上にしてください');
    if (pw !== pw2) return setError('2つのパスワードが同じではありません');
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setError(error.message);
    setPw('');
    setPw2('');
    setDone(true);
  }

  return (
    <section className="card settings-section" aria-labelledby="sec-password">
      <h2 id="sec-password">パスワードを変える</h2>
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <label className="field">
          新しいパスワード（12文字以上）
          <input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        </label>
        <label className="field">
          もう一度
          <input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
        </label>
        {error && <div className="error" role="alert">{error}</div>}
        {done && (
          <p className="hint strong" role="status">
            変えました。次からは、メールアドレスとこのパスワードでログインしてください。
          </p>
        )}
        <button className="secondary" disabled={busy || !pw || !pw2}>
          {busy ? '変えています…' : 'パスワードを変える'}
        </button>
      </form>
    </section>
  );
}

function AccountSection({ onSignOut }: { onSignOut: () => void }) {
  function signOut() {
    const n = queue.unsentCount;
    const msg = n > 0 ? `未送信の記録が${n}件あります。ログアウトすると、この記録は消えます。ログアウトしますか？` : 'ログアウトしますか？';
    if (!window.confirm(msg)) return;
    // この端末に残した記録のコピーと未送信の記録を消してからログアウトする
    queue.clear();
    clearLocalData();
    onSignOut();
  }

  return (
    <section className="card settings-section" aria-labelledby="sec-account">
      <h2 id="sec-account">アカウント</h2>
      <button type="button" className="link-btn danger" onClick={signOut}>
        ログアウト
      </button>
    </section>
  );
}

/** 設定（§5.4） */
export function Settings({ onSignOut }: { onSignOut: () => void }) {
  const [changed, setChanged] = useState(false);
  // 版（commit の先頭7文字）と、作った日時（日本時間）。アプリが新しくなったかを確かめるため、画面の一番下に出す
  const versionText = `版 ${__APP_VERSION__}（${new Date(__APP_BUILT_AT__).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })} 作成）`;
  return (
    <div className="settings-screen">
      <header className="day-header">
        <h1>設定</h1>
      </header>
      {changed && <div className="notice">ターゲットの変更は、ホームに戻ると反映されます</div>}
      <TargetsSection onChanged={() => setChanged(true)} />
      <PresetsSection />
      <WidgetSection />
      <UsageSection />
      <PasswordSection />
      <AccountSection onSignOut={onSignOut} />
      <p className="settings-version">{versionText}</p>
    </div>
  );
}
