// プリセットの整理（§5.5 設定のプリセット）：並び順・しばらく使っていないもの・グループ
export type PresetSort = 'use' | 'recent' | 'name';

export interface PresetLike {
  label: string;
  use_count: number;
  last_used: string | null;
  created_at: string | null;
  group_name?: string;
}

export const STALE_DAYS = 30;
const DAY = 86_400_000;

/** しばらく（30日以上）使っていない。まだ使っていないものは、作ってから30日たったら */
export function isStale(p: PresetLike, now: number, days = STALE_DAYS): boolean {
  const at = p.last_used ?? p.created_at;
  if (!at) return false; // 07 を流す前は分からないので出さない
  return now - Date.parse(at) >= days * DAY;
}

/** 並び順：よく使う順（直近60日の回数）・最近使った順・名前順 */
export function sortPresets<T extends PresetLike>(rows: T[], by: PresetSort): T[] {
  const name = (a: T, b: T) => a.label.localeCompare(b.label, 'ja');
  const time = (p: T) => (p.last_used ? Date.parse(p.last_used) : -Infinity);
  const copy = [...rows];
  if (by === 'name') return copy.sort(name);
  if (by === 'recent') return copy.sort((a, b) => time(b) - time(a) || name(a, b));
  return copy.sort((a, b) => b.use_count - a.use_count || time(b) - time(a) || name(a, b));
}

/** 名前やグループで探す */
export function matchPreset(p: PresetLike, query: string): boolean {
  const q = query.trim();
  return !q || p.label.includes(q) || (p.group_name ?? '').includes(q);
}

/** 使われているグループ（出てきた順・重複なし・空は除く） */
export function presetGroups(rows: { group_name?: string }[]): string[] {
  const out: string[] = [];
  for (const r of rows) {
    const g = (r.group_name ?? '').trim();
    if (g && !out.includes(g)) out.push(g);
  }
  return out;
}

/** 「最後に使った日 11/20 · 12回」 */
export function usageText(p: PresetLike): string {
  if (!p.last_used) return 'まだ使っていない';
  const d = new Date(p.last_used).toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric', timeZone: 'Asia/Tokyo' });
  return `最後 ${d} · 60日で${p.use_count}回`;
}
