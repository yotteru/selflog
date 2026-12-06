// ホームの円（§5.5）：どのターゲットも円。弧は「残り」で、使うほど減っていく。
// 円は4つ（25%ずつ）に区切る。上限型で超えたら、薄いオレンジの下地に、超えた分をオレンジで（1周＝目標の100%超過）。
// 到達型で届いたら薄い青で全部。外側の小さな三角は今日の目安（今日の終わりに目安どおりなら残る位置）。
import { blockFill, isMoney, kindTag, PERIOD_WORD, ringParts, withUnit } from '../lib/display';
import type { Cells } from '../lib/cells';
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

const S = 140;
const C = 70;
const R = 50;
/** 4つのブロック（25%ずつ）のあいだのすきま（ラジアン） */
const GAP = 0.07;

const pt = (r: number, a: number) => [C + r * Math.sin(a), C - r * Math.cos(a)] as const;
/** 上から時計回りの角度 a0〜a1 の弧 */
function arc(a0: number, a1: number): string {
  const [x0, y0] = pt(R, a0);
  const [x1, y1] = pt(R, a1);
  return `M${x0.toFixed(1)},${y0.toFixed(1)} A${R},${R} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1.toFixed(1)},${y1.toFixed(1)}`;
}

/**
 * 円の絵（§5.5・案2）：円を4つ（25%ずつ）に区切り、残りの分だけ時計回りに塗る。残っているブロックの数で、だいたい何%かが分かる。
 * 超えたら下地を薄いオレンジにして、超えた分をオレンジで塗る。到達型で届いたら薄い青で全部。
 * 残りは1周の終わりの側に塗り、使うほど上から時計回りに減る。今日の目安は、円の外側の小さな三角（中心を向く）。真ん中に「残り」と量（割合は出さない）。
 */
function RingSvg({ item, pace, stroke = 13 }: { item: SummaryItem; pace?: Pace | null; stroke?: number }) {
  const p = ringParts(item);
  const overNow = p.over > 0;
  const frac = overNow ? p.over : p.done ? 1 : p.remain;
  const fillCls = overNow ? 'rg-arc over' : p.done ? 'rg-arc done' : 'rg-arc';
  // 残りは1周の終わりの側に塗る（使うほど、上から時計回りに減っていく）。超えた分は上から時計回りに増える
  const blocks = [0, 1, 2, 3].map((k) => {
    const a0 = (k / 4) * 2 * Math.PI + GAP / 2;
    const a1 = ((k + 1) / 4) * 2 * Math.PI - GAP / 2;
    const fill = blockFill(frac, k, !overNow);
    return (
      <g key={k}>
        <path d={arc(a0, a1)} className={overNow ? 'rg-track over' : 'rg-track'} strokeWidth={stroke} />
        {fill && <path d={arc(a0 + (a1 - a0) * fill[0], a0 + (a1 - a0) * fill[1])} className={fillCls} strokeWidth={stroke} />}
      </g>
    );
  });
  // 今日の目安：円の外側に、中心を向いた小さな三角
  let guide = null;
  if (pace && !overNow && !p.done) {
    // 今日の終わりに目安どおりなら、塗りの始まりがここまで進む
    const a = (1 - pace.marker) * 2 * Math.PI;
    const tip = R + stroke / 2 + 1;
    const [x, y] = pt(tip, a);
    const [xo, yo] = pt(tip + 8, a);
    const nx = Math.cos(a) * 4.5;
    const ny = Math.sin(a) * 4.5;
    guide = (
      <path
        className="rg-guide"
        d={`M${x.toFixed(1)},${y.toFixed(1)} L${(xo + nx).toFixed(1)},${(yo + ny).toFixed(1)} L${(xo - nx).toFixed(1)},${(yo - ny).toFixed(1)} Z`}
      />
    );
  }
  const fs = p.value.length > 6 ? 18 : p.value.length > 4 ? 22 : 28;
  return (
    <svg viewBox={`0 0 ${S} ${S}`} aria-hidden="true">
      {blocks}
      {guide}
      <text x={C} y={C - 10} textAnchor="middle" className={`rg-word ${overNow ? 'over' : ''}`}>
        {p.word}
      </text>
      <text x={C} y={C + 15} textAnchor="middle" fontSize={fs} className={`rg-value ${overNow ? 'over' : p.done ? 'done' : ''}`}>
        {p.value}
        {p.unit && (
          <tspan className="rg-unit" dx="2">
            {p.unit}
          </tspan>
        )}
      </text>
    </svg>
  );
}

const usedWord = (item: SummaryItem) => (isMoney(item) || !item.key ? '使った' : '摂取');

/** 栄養のカードの上の大きな円（カロリーなど先頭のターゲット）。右に名前・「摂取 X / 目標」（今日の目安は円の外側の三角だけ。一言と量は 12/5 にやめた） */
export function RingCard({ item, pace }: { item: SummaryItem; pace?: Pace | null }) {
  const p = ringParts(item);
  return (
    <div className="ring-big" aria-label={`${item.name} ${p.word} ${p.value}${p.unit}`}>
      <div className="ring">
        <RingSvg item={item} pace={pace} stroke={12} />
      </div>
      <div className="ring-side">
        <div className="title-row">
          <span className="name">{item.name}</span>
          <span className="tag">{kindTag(item)}</span>
        </div>
        <span className="ring-act">
          <small>{usedWord(item)}</small>
          <b>{withUnit(item, item.used)}</b>
          <span>/ {withUnit(item, item.goal)}</span>
        </span>
      </div>
    </div>
  );
}

/** 小さな円（栄養のカード）。下に名前・「実績（太く） / 目標」を1行で */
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
        <b>{withUnit(item, item.used)}</b> / {withUnit(item, item.goal)}
      </span>
    </div>
  );
}

/**
 * お金の棒（お金のカード）：4つ（25%ずつ）に区切り、残りの分だけ青く塗る（円と同じ）。超えたら薄いオレンジの下地に、超えた分をオレンジで。
 * 文字は2行：1行目「名前（今月）……残り ¥8,000」、2行目「使った ¥2,000 / ¥10,000」（割合は出さない）。大きな金額でも重ならない。
 * 今日の目安は棒を縦に横切る細い線。
 * 週・月のターゲットは、棒の代わりに日めくりのマス（cells）：過ぎた日は濃く、見ている日は枠、使った日は色つき。2行目の右に「ペースより X 余裕」。
 */
export function MoneyBar({ item, pace, cells }: { item: SummaryItem; pace?: Pace | null; cells?: Cells | null }) {
  const p = ringParts(item);
  const overNow = p.over > 0;
  const frac = overNow ? p.over : p.done ? 1 : p.remain;
  const period = item.period ?? 'day';
  return (
    <div className="money-bar" aria-label={`${item.name} ${p.word} ${p.value}${cells ? ` · ${cells.text}` : pace ? ` · ${pace.text}` : ''}`}>
      <div className="mb-l1">
        <span className="nm">
          {item.name}
          {period !== 'day' && <small>{PERIOD_WORD[period].current}</small>}
        </span>
        <span className={`left ${overNow ? 'over' : ''}`}>
          {p.word}
          <b>{p.value}</b>
        </span>
      </div>
      {cells ? (
        <div
          className="mb-cells"
          style={{
            gridTemplateColumns: `repeat(${cells.cells.length}, minmax(0, 1fr))`,
          }}
          aria-hidden="true"
        >
          {cells.cells.map((c) => (
            <span key={c.day} className={`cell ${c.state} ${c.spent ? (overNow ? 'spent over' : 'spent') : ''}`} />
          ))}
        </div>
      ) : (
        <div className="mb-track">
          {[0, 1, 2, 3].map((k) => {
            const f = Math.max(0, Math.min(1, frac * 4 - k));
            return (
              <span key={k} className={`blk ${overNow ? 'over' : ''}`}>
                {f > 0 && <i style={{ width: `${(f * 100).toFixed(1)}%` }} />}
              </span>
            );
          })}
          {/* 今日の目安：棒を縦に横切る細い線（文字に重ならない） */}
          {pace && !overNow && <i className="mb-guide" style={{ left: `${(pace.marker * 100).toFixed(1)}%` }} aria-hidden="true" />}
        </div>
      )}
      <div className="mb-l2">
        <span>
          {usedWord(item)} <b>{withUnit(item, item.used)}</b> / {withUnit(item, item.goal)}
        </span>
        {cells && <span className={`mb-pace ${cells.tone}`}>{cells.text}</span>}
      </div>
    </div>
  );
}
