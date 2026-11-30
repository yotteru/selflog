// お金の枠（食費・交際費・買い物など、単位が円のターゲット）の入力のまとめ方（§3.3・§5.5）
import type { Amounts } from './types';

/** 入力欄に出すターゲット */
export interface MoneyField {
  target_id: string;
  key: string | null;
  unit: string;
}

export const isMoneyField = (i: MoneyField) => i.key === 'money' || i.unit === '円';

/**
 * お金の欄を1つにまとめるか。お金の枠（食費・交際費・買い物など）が2つ以上あり、
 * 直す記録の値がどれか1つの枠にしか入っていないとき、1つの欄＋枠の選択にする。
 * 返す枠：値が入っている枠、なければ食費（key が money）。まとめられなければ null（枠ごとの欄のまま）
 */
export function moneyChoice(items: MoneyField[], initial?: Amounts): { ids: string[]; selected: string } | null {
  const money = items.filter(isMoneyField);
  if (money.length < 2) return null;
  const filled = money.filter((i) => (initial?.[i.target_id] ?? 0) > 0);
  if (filled.length > 1) return null;
  const selected = filled[0] ?? money.find((i) => i.key === 'money') ?? money[0];
  return { ids: money.map((i) => i.target_id), selected: selected.target_id };
}

