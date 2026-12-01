import { describe, expect, it } from 'vitest';
import { groupSections, isStale, matchPreset, presetGroups, sortPresets, usageText } from './presets';

const now = Date.parse('2026-11-30T12:00:00+09:00');
const p = (label: string, o: Partial<{ use_count: number; last_used: string | null; created_at: string | null; group_name: string }> = {}) => ({
  label, use_count: 0, last_used: null, created_at: '2026-10-01T00:00:00Z', group_name: '', ...o,
});

describe('しばらく（30日以上）使っていない', () => {
  it('最後に使ってから30日以上', () => {
    expect(isStale(p('a', { last_used: '2026-10-30T12:00:00+09:00' }), now)).toBe(true);
    expect(isStale(p('a', { last_used: '2026-11-10T12:00:00+09:00' }), now)).toBe(false);
  });
  it('まだ使っていないものは、作ってから30日たったら。作ったばかりなら入れない', () => {
    expect(isStale(p('a', { created_at: '2026-10-01T00:00:00Z' }), now)).toBe(true);
    expect(isStale(p('a', { created_at: '2026-11-25T00:00:00Z' }), now)).toBe(false);
  });
  it('日付が分からない（07 を流す前）なら入れない', () => {
    expect(isStale(p('a', { created_at: null }), now)).toBe(false);
  });
});

describe('並び順', () => {
  const rows = [
    p('おにぎり', { use_count: 3, last_used: '2026-11-20T00:00:00Z' }),
    p('コーヒー', { use_count: 9, last_used: '2026-11-01T00:00:00Z' }),
    p('あんぱん', { use_count: 0 }),
  ];
  it('よく使う順・最近使った順・名前順', () => {
    expect(sortPresets(rows, 'use').map((r) => r.label)).toEqual(['コーヒー', 'おにぎり', 'あんぱん']);
    expect(sortPresets(rows, 'recent').map((r) => r.label)).toEqual(['おにぎり', 'コーヒー', 'あんぱん']);
    expect(sortPresets(rows, 'name').map((r) => r.label)).toEqual(['あんぱん', 'おにぎり', 'コーヒー']);
  });
});

describe('探す・グループ・使った回数の表示', () => {
  it('名前かグループに含まれていれば見つかる', () => {
    expect(matchPreset(p('缶コーヒー', { group_name: '飲み物' }), '飲み')).toBe(true);
    expect(matchPreset(p('缶コーヒー'), 'おにぎり')).toBe(false);
  });
  it('グループは重複なし・空は除く', () => {
    expect(presetGroups([p('a', { group_name: 'コンビニ' }), p('b'), p('c', { group_name: 'コンビニ' }), p('d', { group_name: '外食' })])).toEqual(['コンビニ', '外食']);
  });
  it('最後に使った日と回数', () => {
    expect(usageText(p('a', { use_count: 12, last_used: '2026-11-20T03:00:00Z' }))).toBe('最後 11/20 · 60日で12回');
    expect(usageText(p('a'))).toBe('まだ使っていない');
  });
});

describe('グループごとに分ける（折りたたみ）', () => {
  it('グループは最初に出てきた順、グループなしはいちばん下。中の並びはそのまま', () => {
    const rows = [p('a', { group_name: '飲み物' }), p('b'), p('c', { group_name: 'コンビニ' }), p('d', { group_name: '飲み物' })];
    expect(groupSections(rows).map((s) => [s.name, s.rows.map((r) => r.label)])).toEqual([
      ['飲み物', ['a', 'd']],
      ['コンビニ', ['c']],
      ['', ['b']],
    ]);
  });
  it('グループが1つも無ければ「グループなし」だけ', () => {
    expect(groupSections([p('a'), p('b')]).map((s) => s.name)).toEqual(['']);
  });
});
