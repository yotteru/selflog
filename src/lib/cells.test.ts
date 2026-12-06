import { describe, expect, it } from 'vitest';
import { byPeriod, dayCells } from './cells';
import type { RangeRow } from './types';

const row = (day: string, used: number, target_id = 's', period: 'week' | 'month' = 'month', goal = 10000): RangeRow => ({
  day_key: day, target_id, key: null, name: '交際費', unit: '円', kind: 'cap', sort: 6, period, goal, daily_goal: goal / 31, used, confirmed: true,
});
const social = { target_id: 's', period: 'month' as const, goal: 10000, key: null, unit: '円' };

describe('日めくりのマス', () => {
  it('月は日数分。過ぎた日・見ている日・これからの日、使った日', () => {
    const rows = [row('2026-12-01', 3830), row('2026-12-04', 0), row('2026-12-10', 2500)];
    const c = dayCells(social, rows, '2026-12-04')!;
    expect(c.cells).toHaveLength(31);
    expect(c.cells.slice(0, 5).map((x) => x.state)).toEqual(['past', 'past', 'past', 'today', 'future']);
    expect(c.cells[0].spent).toBe(true);
    expect(c.cells[9].spent).toBe(true);
    // 見ている日より後に使った分は数えない
    expect(c.used).toBe(3830);
    // 4日分のペース 10,000×4/31 ≒ 1,290 より 2,540 多い
    expect(c.text).toBe('ペースより ¥2,540 使いすぎ');
    expect(c.tone).toBe('over');
  });
  it('週は月曜はじまりの7マス。使っていなければ余裕', () => {
    const rows = [row('2026-11-30', 0, 'z', 'week', 2000)];
    const c = dayCells({ target_id: 'z', period: 'week', goal: 2000, key: null, unit: '円' }, rows, '2026-12-04')!;
    expect(c.cells.map((x) => x.day)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(c.text).toBe('ペースより ¥1,429 余裕');
  });
  it('1日の目標・データが無いときは出さない', () => {
    expect(dayCells({ ...social, period: 'day' }, [row('2026-12-01', 1)], '2026-12-04')).toBeNull();
    expect(dayCells(social, null, '2026-12-04')).toBeNull();
    expect(dayCells(social, [row('2026-12-01', 1, 'x')], '2026-12-04')).toBeNull();
  });
  it('並びは日・週・月の順（同じなら今の順）', () => {
    const items = [{ n: 'a', period: 'month' as const }, { n: 'b', period: 'day' as const }, { n: 'c', period: 'week' as const }, { n: 'd', period: 'month' as const }];
    expect(byPeriod(items).map((x) => x.n)).toEqual(['b', 'c', 'a', 'd']);
  });
});
