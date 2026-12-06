// 表示の文言・色・ゲージ（仕様 §3.4、v1 のゲージ）。画面から切り離して、テストで確かめられるようにしている。
//
// ゲージは上限型・到達型とも「残量」の向き：最初は満タンで、使う（摂る）ほど減っていく。
//   - 上限型：0 を過ぎたら、目標の線の右に超えた分がオレンジで伸びる
//   - 到達型：0 になったら「達成 ✓」
import { formatDayLabel } from './dayKey';
import type { Amounts, Period, SummaryItem } from './types';

export type View = 'front' | 'back';
/** accent=青（ふつう）, over=オレンジ（超過）, ink=黒（裏の表示） */
export type Tone = 'accent' | 'over' | 'ink';

export const COLORS = { accent: '#1D4ED8', over: '#C2410C', ink: '#111111' } as const;

export function fmt(n: number): string {
  return Math.round(Math.abs(n)).toLocaleString('ja-JP');
}

export function isMoney(item: { key: string | null; unit: string }): boolean {
  return item.key === 'money' || item.unit === '円';
}

/** 1,340kcal / ¥420 / 72g */
export function withUnit(item: { key: string | null; unit: string }, n: number): string {
  return isMoney(item) ? `¥${fmt(n)}` : `${fmt(n)}${item.unit}`;
}

const clamp = (x: number, lo = 0, hi = 1) => (Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : lo);

export const PERIOD_WORD: Record<Period, { short: string; label: string; current: string }> = {
  day: { short: '日', label: '1日', current: '今日' },
  week: { short: '週', label: '1週間', current: '今週' },
  month: { short: '月', label: '1か月', current: '今月' },
};

/** 「上限・日」「到達・週」 */
export function kindTag(item: Pick<SummaryItem, 'kind' | 'period'>): string {
  return `${KIND_TAG[item.kind]}・${PERIOD_WORD[item.period ?? 'day'].short}`;
}

export interface Gauge {
  /** 残りの割合（0〜1）。棒は目標の線までのうち、この割合だけ伸びる */
  fill: number;
  /** 超えた割合（0〜0.25 で頭打ち）。上限型で目標を超えたときだけ */
  over: number;
  /** 「残61%」「+13%」。達成したら空 */
  pct: string;
}

export function gauge(item: Pick<SummaryItem, 'kind' | 'goal' | 'used'>): Gauge {
  const ratio = item.goal > 0 ? item.used / item.goal : item.used > 0 ? Infinity : 0;
  if (item.kind === 'reach' && ratio >= 1) return { fill: 0, over: 0, pct: '' };
  if (item.kind === 'cap' && ratio > 1) {
    return { fill: 0, over: clamp(ratio - 1, 0, 0.25), pct: Number.isFinite(ratio) ? `+${Math.round((ratio - 1) * 100)}%` : '超過' };
  }
  return { fill: clamp(1 - ratio), over: 0, pct: `残${Math.round(clamp(1 - ratio) * 100)}%` };
}

export interface Described {
  /** 残り / 超過 / あと / 達成 ✓ / 摂取 / 使った */
  label: string;
  /** 値（単位つき）。達成のときは空 */
  value: string;
  /** 週・月の目標のときの補足（「今週（11/17〜）· 今日 ¥580」） */
  sub: string;
  gauge: Gauge;
  tone: Tone;
  done: boolean;
  over: boolean;
}

export function describe(item: SummaryItem, view: View): Described {
  const over = item.kind === 'cap' && item.remaining < 0;
  const done = item.kind === 'reach' && item.remaining <= 0;
  const period = item.period ?? 'day';
  const sub =
    period === 'day'
      ? ''
      : `${PERIOD_WORD[period].current}（${item.period_start ? formatDayLabel(item.period_start).replace(/（.）/, '') : ''}〜）· 今日 ${withUnit(item, item.day_used ?? 0)}`;
  const g = gauge(item);

  if (view === 'back') {
    const money = isMoney(item);
    const value = money || item.key === 'kcal' ? withUnit(item, item.used) : `${withUnit(item, item.used)} / ${withUnit(item, item.goal)}`;
    return { label: money ? '使った' : '摂取', value, sub, gauge: g, tone: over ? 'over' : 'ink', done, over };
  }
  if (item.kind === 'reach') {
    return { label: done ? '達成 ✓' : 'あと', value: done ? '' : withUnit(item, item.remaining), sub, gauge: g, tone: 'accent', done, over: false };
  }
  return { label: over ? '超過' : '残り', value: withUnit(item, item.remaining), sub, gauge: g, tone: over ? 'over' : 'accent', done: false, over };
}

/** カロリーの状態の言葉 */
export function statusWord(item: Pick<SummaryItem, 'kind' | 'goal' | 'used'>): string {
  const ratio = item.goal > 0 ? item.used / item.goal : 0;
  if (item.kind === 'reach') return ratio >= 1 ? '達成' : ratio >= 0.8 ? 'あと少し' : 'まだこれから';
  if (ratio > 1) return '超過';
  if (ratio >= 0.8) return 'あと少しで上限';
  return 'まだ余裕あり';
}

export const KIND_TAG = { reach: '到達', cap: '上限' } as const;

/** 記録した量を足し引きして、残量を計算し直す（サーバーに届く前の楽観的な表示に使う） */
export function applyAmounts(items: SummaryItem[], delta: Amounts, sign: 1 | -1 = 1): SummaryItem[] {
  return items.map((it) => {
    const d = delta[it.target_id];
    if (!d) return it;
    const used = it.used + sign * d;
    const remaining = it.goal - used;
    const state = it.kind === 'reach' ? (remaining <= 0 ? 'done' : 'ok') : remaining < 0 ? 'over' : 'ok';
    return { ...it, used, remaining, state, day_used: it.day_used == null ? it.day_used : it.day_used + sign * d };
  });
}

/** プリセットの説明：「120kcal · P24」「180kcal · ¥150」 */
export function presetSub(amounts: Amounts, items: Pick<SummaryItem, 'target_id' | 'key' | 'unit'>[]): string {
  const by = (key: string) => {
    const t = items.find((i) => i.key === key);
    return t ? amounts[t.target_id] ?? 0 : 0;
  };
  const parts: string[] = [];
  if (by('kcal')) parts.push(`${fmt(by('kcal'))}kcal`);
  // お金はどの枠（食費・交際費など）でも足して出す
  const money = items.filter((i) => isMoney(i)).reduce((a, i) => a + (amounts[i.target_id] ?? 0), 0);
  if (money) parts.push(`¥${fmt(money)}`);
  else if (by('p')) parts.push(`P${fmt(by('p'))}`);
  return parts.join(' · ') || '—';
}

export interface RingParts {
  /** 青い弧（残り）の長さ。1周＝目標 */
  remain: number;
  /** オレンジの弧（超えた分）の長さ。1周＝目標の100%超過で頭打ち。上限型で超えたときだけ */
  over: number;
  /** 到達型で届いた（薄い青で1周） */
  done: boolean;
  /** 真ん中の小さな言葉：残り・あと・超過・達成 */
  word: string;
  /** 真ん中の大きな数（お金は ¥ つき、達成は ✓） */
  value: string;
  /** 数の下の単位（お金と達成は空） */
  unit: string;
  /** 割合の一言（「残り34%」「+12%」。達成は空） */
  pct: string;
}

/** ホームの円（§5.5）：弧は残り（使うほど減る）。超えたらオレンジの弧で超えた分 */
export function ringParts(item: Pick<SummaryItem, 'kind' | 'goal' | 'used' | 'remaining' | 'key' | 'unit'>): RingParts {
  const left = item.remaining;
  const g = item.goal > 0 ? item.goal : 1;
  const money = isMoney(item);
  const num = (n: number) => (money ? `¥${fmt(n)}` : fmt(n));
  if (item.kind === 'reach' && left <= 0) return { remain: 0, over: 0, done: true, word: '達成', value: '✓', unit: '', pct: '' };
  if (item.kind === 'cap' && left < 0) {
    const over = -left / g;
    return { remain: 0, over: Math.min(1, over), done: false, word: '超過', value: num(-left), unit: money ? '' : item.unit, pct: `+${Math.round(over * 100)}%` };
  }
  const remain = Math.min(1, Math.max(0, left / g));
  return { remain, over: 0, done: false, word: item.kind === 'reach' ? 'あと' : '残り', value: num(left), unit: money ? '' : item.unit, pct: `${item.kind === 'reach' ? 'あと' : '残り'}${Math.round(remain * 100)}%` };
}

/**
 * 「名前で調べる」で検索が使えなかった理由を、日本語の一言にする（詳細の英語はそのまま後ろに小さく出す）。
 * searchError の例：「gemini-2.5-flash:429:generate_content_free_tier_requests limit=20 model=gemini-2.5-flash retry=34s」
 */
export function searchErrorText(searchError: string | undefined): string {
  const e = searchError ?? '';
  if (!e) return 'Google 検索が使えなかったため、検索なしで Gemini の知識から出した値です。';
  if (e === 'search_no_values' || e === 'search_unreadable' || e === 'search_no_results') return '検索では値が見つからなかったため、検索なしで Gemini の知識から出した値です。';
  if (e.startsWith('tavily:')) return 'Web 検索（Tavily）が使えなかったため、検索なしで Gemini の知識から出した値です（キーの設定・月の回数の上限を確かめてください）。';
  if (/:429:/.test(e)) {
    const limit = /limit=(\d+)/.exec(e)?.[1];
    const retry = /retry=(\d+)s/.exec(e)?.[1];
    const why =
      limit === '0'
        ? 'このキーのプロジェクトでは、検索つきのモデルの無料枠が0回になっています'
        : `検索つきの Gemini が無料枠の上限${limit ? `（${limit}回）` : ''}に当たりました`;
    const wait = retry ? `。約${retry}秒後に戻ります` : '';
    return `${why}${wait}。そのため、検索なしで Gemini の知識から出した値です。`;
  }
  return 'Google 検索が使えなかったため、検索なしで Gemini の知識から出した値です。';
}

/** 失敗の詳細から、日本語の一言を足す（混み合いなど。分からなければ空） */
export function failureHint(detail: string | undefined): string {
  const d = detail ?? '';
  if (/:503:|UNAVAILABLE|overloaded|high demand/i.test(d)) return 'Gemini が混み合っています。少し待ってからもう一度押してください。';
  if (/:500:|INTERNAL/i.test(d)) return 'Gemini で一時的なエラーが起きました。少し待ってからもう一度押してください。';
  return '';
}

/**
 * 4つのブロック（25%ずつ）のうち k 番目（0〜3、上から時計回り）で塗る範囲（ブロックの中の 0〜1）。塗らなければ null。
 * fromEnd=true：残りの分を「1周の終わりの側」に塗る。使うほど、塗りの始まりが上から時計回りに進んで減る（時計の針と同じ向き）。
 * fromEnd=false：上から時計回りに frac だけ塗る（超えた分など、増えていくもの）。
 */
export function blockFill(frac: number, k: number, fromEnd: boolean): [number, number] | null {
  const f = Math.max(0, Math.min(1, frac));
  const b0 = k / 4;
  const b1 = (k + 1) / 4;
  const [s, e] = fromEnd ? [1 - f, 1] : [0, f];
  const lo = Math.max(s, b0);
  const hi = Math.min(e, b1);
  if (hi - lo < 0.0025) return null;
  return [(lo - b0) * 4, (hi - b0) * 4];
}

const PERIOD_RANK = { day: 0, week: 1, month: 2 } as const;
/** 日・週・月の順（同じなら今の並び） */
export function byPeriod<T extends { period?: 'day' | 'week' | 'month' | null }>(items: T[]): T[] {
  return items
    .map((it, i) => ({ it, i }))
    .sort((a, b) => PERIOD_RANK[a.it.period ?? 'day'] - PERIOD_RANK[b.it.period ?? 'day'] || a.i - b.i)
    .map((x) => x.it);
}
