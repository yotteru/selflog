-- 残量アプリ（zanryo）: プリセットの整理（しまう・グループ・最後に使った日）
-- 06_holidays.sql の後に1回だけ流す。
--
-- - presets に「しまった（archived）」と「グループ（group_name）」を足す。
--   しまったプリセットは＋の一覧に出さない（消さない。設定から戻せる）。
-- - presets_list：設定と＋の画面用に、直近60日に使った回数・最後に使った日・しまったか・グループを返す。
-- 流す前でもアプリは動く（しまう・グループ・最後に使った日が出ないだけ）。

-- 二重に実行しないための確認（実行済みなら、何も変えずにここで止まる）
do $$
begin
  if to_regprocedure('zanryo.presets_list()') is not null then
    raise exception '07_presets_organize.sql はすでに実行済みです。もう一度流す必要はありません（何も変更していません）。';
  end if;
end
$$;

alter table zanryo.presets
  add column archived boolean not null default false,
  add column group_name text not null default '' check (char_length(group_name) <= 20);
comment on column zanryo.presets.archived is 'しまった（＋の一覧に出さない）。消さずに残し、設定から戻せる';
comment on column zanryo.presets.group_name is 'グループ（例: コンビニ・外食）。空ならグループなし';

-- 使った回数は直近60日（presets_ranked と同じ）。最後に使った日は全期間。取り消した記録は数えない。
-- created_at は「作ったばかりで、まだ使っていない」ものを「しばらく使っていない」に入れないために返す。
-- security invoker なので RLS が効き、自分のプリセットだけが返る。
create function zanryo.presets_list()
returns table (
  id uuid, label text, sort int, amounts jsonb, use_count bigint, last_used timestamptz, archived boolean, group_name text, created_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select p.id, p.label, p.sort, p.amounts,
         count(e.id) filter (where e.recorded_at > now() - interval '60 days') as use_count,
         max(e.recorded_at) as last_used,
         p.archived, p.group_name, p.created_at
  from zanryo.presets p
  left join zanryo.entries e
    on e.preset_id = p.id
   and e.deleted_at is null
  group by p.id
  order by count(e.id) filter (where e.recorded_at > now() - interval '60 days') desc, p.sort, p.label
$$;

revoke all on function zanryo.presets_list() from public, anon;
grant execute on function zanryo.presets_list() to authenticated;
