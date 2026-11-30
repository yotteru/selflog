import { beforeEach, describe, expect, it } from 'vitest';
import { asUser, createUser, freshDb, readSql, type Db } from './harness';

const A = '00000000-0000-0000-0000-00000000000a';
const B = '00000000-0000-0000-0000-00000000000b';
let db: Db;
const q = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) =>
  (await db.query<T>(sql, params)).rows;

beforeEach(async () => {
  db = await freshDb();
  await createUser(db, A);
  await createUser(db, B);
});

const preset = (uid: string, label: string) =>
  asUser(db, uid, async () => (await q<{ id: string }>(`insert into zanryo.presets (label, sort, amounts) values ($1, 1, '{}') returning id`, [label]))[0].id);

describe('presets_list（07_presets_organize.sql）', () => {
  it('使った回数（直近60日）・最後に使った日（全期間）・しまったか・グループを返す', async () => {
    await asUser(db, A, () => q('select zanryo.bootstrap()'));
    const a = await preset(A, 'おにぎり');
    const b = await preset(A, '缶コーヒー');
    await asUser(db, A, () => q(`select zanryo.add_entry('preset', '{}'::jsonb, 'x', $1)`, [a]));
    // 90日前に1回だけ使ったもの：回数は 0、最後に使った日は出る
    await asUser(db, A, () => q(`update zanryo.presets set archived = true, group_name = '飲み物' where id = $1`, [b]));
    // 31日より前には記録できない（トリガー）ので、テストの中だけトリガーを止めて入れる
    await q(`set session_replication_role = replica`);
    await q(
      `insert into zanryo.entries (user_id, recorded_at, day_key, label, source, preset_id) values ($1, now() - interval '90 days', (now() - interval '90 days')::date, 'x', 'preset', $2)`,
      [A, b],
    );
    await q(`set session_replication_role = origin`);
    const rows = await asUser(db, A, () =>
      q<{ label: string; use_count: string; used: boolean; archived: boolean; group_name: string }>(
        'select label, use_count::text, last_used is not null as used, archived, group_name from zanryo.presets_list()',
      ),
    );
    expect(rows).toEqual([
      { label: 'おにぎり', use_count: '1', used: true, archived: false, group_name: '' },
      { label: '缶コーヒー', use_count: '0', used: true, archived: true, group_name: '飲み物' },
    ]);
  });

  it('他人のプリセットは返らない・グループは20文字まで', async () => {
    const a = await preset(A, 'Aの');
    expect(await asUser(db, B, () => q('select * from zanryo.presets_list()'))).toEqual([]);
    await expect(asUser(db, A, () => q(`update zanryo.presets set group_name = repeat('あ', 21) where id = $1`, [a]))).rejects.toThrow();
  });

  it('二重に流すと止まる', async () => {
    await expect(db.exec(readSql('07_presets_organize.sql'))).rejects.toThrow(/すでに実行済みです/);
  });
});
