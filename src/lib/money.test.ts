import { describe, expect, it } from 'vitest';
import { moneyChoice } from './money';

const items = [
  { target_id: 'k', key: 'kcal', unit: 'kcal' },
  { target_id: 'm', key: 'money', unit: '円' },
  { target_id: 's', key: null, unit: '円' },
  { target_id: 'b', key: null, unit: '円' },
];

describe('お金の欄を1つにまとめる（用途はプルダウン）', () => {
  it('新しく記録するときは、食費（key が money）を選んでおく', () => {
    expect(moneyChoice(items)).toEqual({ ids: ['m', 's', 'b'], selected: 'm' });
  });
  it('過去の記録を直すときは、値が入っている枠を選んでおく', () => {
    expect(moneyChoice(items, { k: 500, s: 3000 })).toEqual({ ids: ['m', 's', 'b'], selected: 's' });
  });
  it('お金の枠が1つだけなら、まとめない（今までどおりの欄）', () => {
    expect(moneyChoice(items.slice(0, 2))).toBeNull();
  });
  it('2つ以上の枠に値が入っている記録は、まとめずに枠ごとの欄で直す', () => {
    expect(moneyChoice(items, { m: 500, s: 3000 })).toBeNull();
  });
});
