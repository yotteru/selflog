// ホームの週・月のお金の「日めくりのマス」（§5.5・12/6〜）
// 棒の代わりに、期間の日数分（週は7・月は28〜31）のマスを並べる。過ぎた日は濃く、見ている日は枠、使った日は色つき。
// 下に「ペースより X 余裕／使いすぎ」：期間の目標を日数で均等に分けたとき、見ている日の終わりまでに使っていてよい量と比べる。
import { addDays } from './dayKey';
import { withUnit } from './display';
import { guideRange } from './pace';
import type { RangeRow, SummaryItem } from './types';

export type CellState = 'past' | 'today' | 'future';

export interface DayCell {
  day: string;
  state: CellState;
  /** その日に使った（記録した量が 0 より大きい） */
  spent: boolean;
}

export interface Cells {
  cells: DayCell[];
  /** 見ている日までに使った量（期間のはじめから） */
  used: number;
  text: string;
  tone: 'ahead' | 'over' | 'even';
}

/** 期間が週・月のターゲットだけ。期間のデータが無ければ null */
export function dayCells(item: Pick<SummaryItem, 'target_id' | 'period' | 'goal' | 'key' | 'unit'>, rows: RangeRow[] | null | undefined, day: string): Cells | null {
  const period = item.period ?? 'day';
  if (period === 'day' || !rows) return null;
  const mine = rows.filter((r) => r.target_id === item.target_id);
  if (mine.length === 0) return null;
  const { from, to } = guideRange(item, day);
  const byDay = new Map(mine.map((r) => [r.day_key, r.used]));
  const cells: DayCell[] = [];
  let used = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const u = byDay.get(d) ?? 0;
    if (d <= day) used += u;
    cells.push({ day: d, state: d < day ? 'past' : d === day ? 'today' : 'future', spent: u > 0 });
  }
  const passed = cells.filter((c) => c.state !== 'future').length;
  const diff = (item.goal * passed) / cells.length - used; // + ならペースより少ない
  const amount = withUnit(item, Math.abs(diff));
  if (Math.abs(diff) < 0.5) return { cells, used, text: 'ペースどおり', tone: 'even' };
  return diff > 0 ? { cells, used, text: `ペースより ${amount} 余裕`, tone: 'ahead' } : { cells, used, text: `ペースより ${amount} 使いすぎ`, tone: 'over' };
}

const RANK = { day: 0, week: 1, month: 2 } as const;
/** 日・週・月の順（同じなら今の並び） */
export function byPeriod<T extends Pick<SummaryItem, 'period'>>(items: T[]): T[] {
  return items.map((it, i) => ({ it, i })).sort((a, b) => RANK[a.it.period ?? 'day'] - RANK[b.it.period ?? 'day'] || a.i - b.i).map((x) => x.it);
}
