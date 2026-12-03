// ホームの円（§5.5）：どのターゲットも円。弧は「残り」で、使うほど減っていく。
// 上限型で超えたら、薄いオレンジの輪の上に、超えた分をオレンジの弧で（1周＝目標の100%超過）。
// 到達型で届いたら薄い青で1周。黒い点は今日の目安（今日の終わりに目安どおりなら残る位置）。
import { isMoney, kindTag, PERIOD_WORD, ringParts, withUnit } from '../lib/display';
import type { Pace } from '../lib/pace';
import type { SummaryItem } from '../lib/types';

/** 「目標 50g · 目安 40g · 摂取 32g」「今週の目標 ¥7,000 · 目安 ¥1,000 · 使った ¥3,760 · 今日 ¥580」 */
export function goalLine(item: SummaryItem, pace?: Pace | null): string {
  const period = item.period ?? 'day';
  const goalWord = period === 'day' ? '目標' : `${PERIOD_WORD[period].current}の目標`;
  const usedWord = isMoney(item) || !item.key ? '使った' : '摂取';
  const parts = [`${goalWord} ${withUnit(item, item.goal)}`];
  // 今日の目安（今週・今月の残りを残りの日で分けた今日の分）
  if (pace) parts.push(`目安 ${withUnit(item, pace.guide)}`);
  parts.push(`${usedWord} ${withUnit(item, item.used)}`);
  if (period !== 'day') parts.push(`今日 ${withUnit(item, item.day_used ?? 0)}`);
  return parts.join(' · ');
}

const S = 120;
const C = 60;
const R = 50;
const L = 2 * Math.PI * R;

/** 円の絵（大きな円・小さな円で共通）。大きさは CSS で決める */
function RingSvg({ item, pace, stroke = 12 }: { item: SummaryItem; pace?: Pace | null; stroke?: number }) {
  const p = ringParts(item);
  const overNow = p.over > 0;
  const arc = (frac: number, cls: string) =>
    frac > 0.002 ? (
      <circle
        cx={C}
        cy={C}
        r={R}
        className={cls}
        strokeWidth={stroke}
        strokeDasharray={`${(Math.min(frac, 1) * L).toFixed(1)} ${L.toFixed(1)}`}
        transform={`rotate(-90 ${C} ${C})`}
      />
    ) : null;
  const a = pace && !overNow && !p.done ? pace.marker * 2 * Math.PI : null;
  const fs = p.value.length > 6 ? 17 : p.value.length > 4 ? 21 : 26;
  return (
    <svg viewBox={`0 0 ${S} ${S}`} aria-hidden="true">
      <circle cx={C} cy={C} r={R} className={overNow ? 'rg-track over' : 'rg-track'} strokeWidth={stroke} />
      {overNow ? arc(p.over, 'rg-arc over') : p.done ? arc(1, 'rg-arc done') : arc(p.remain, 'rg-arc')}
      {a != null && <circle className="pace-dot" cx={(C + R * Math.sin(a)).toFixed(1)} cy={(C - R * Math.cos(a)).toFixed(1)} r="5" />}
      <text x={C} y={C - 11} textAnchor="middle" className={`rg-word ${overNow ? 'over' : ''}`}>
        {p.word}
      </text>
      <text x={C} y={C + 12} textAnchor="middle" fontSize={fs} className={`rg-value ${overNow ? 'over' : p.done ? 'done' : ''}`}>
        {p.value}
      </text>
      {p.unit && (
        <text x={C} y={C + 27} textAnchor="middle" className="rg-unit">
          {p.unit}
        </text>
      )}
    </svg>
  );
}

const usedWord = (item: SummaryItem) => (isMoney(item) || !item.key ? '使った' : '摂取');

/** 一番上の大きな円（カロリーなど先頭のターゲット）。右に名前・実績 / 目標・目安 */
export function RingCard({ item, pace }: { item: SummaryItem; pace?: Pace | null }) {
  const p = ringParts(item);
  return (
    <section className="card ring-card" aria-label={`${item.name} ${p.word} ${p.value}${p.unit}`}>
      <div className="ring">
        <RingSvg item={item} pace={pace} stroke={11} />
      </div>
      <div className="ring-side">
        <div className="title-row">
          <span className="name">{item.name}</span>
          <span className="tag">{kindTag(item)}</span>
        </div>
        <span className="ring-act">
          <small>{usedWord(item)}</small>
          <b>{withUnit(item, item.used)}</b>
          <span> / {withUnit(item, item.goal)}</span>
        </span>
        {pace && <span className={`status-pill pace ${pace.tone}`}>▼ {pace.text}</span>}
        {pace && <span className="ring-meta">今日の目安 {withUnit(item, pace.guide)}</span>}
      </div>
    </section>
  );
}

/** 小さな円（栄養・お金のカード）。下に名前・実績（太く）・「/ 目標」 */
export function MiniRing({ item, pace }: { item: SummaryItem; pace?: Pace | null }) {
  const p = ringParts(item);
  const period = item.period ?? 'day';
  return (
    <div className="mini-ring" aria-label={`${item.name} ${p.word} ${p.value}${p.unit}${pace ? ` · ${pace.text}` : ''}`}>
      <RingSvg item={item} pace={pace} />
      <span className="nm">
        {item.name}
        {period !== 'day' && <small>{PERIOD_WORD[period].current}</small>}
      </span>
      <span className="act">
        <b>{withUnit(item, item.used)}</b>
        <span>/ {withUnit(item, item.goal)}</span>
      </span>
    </div>
  );
}
