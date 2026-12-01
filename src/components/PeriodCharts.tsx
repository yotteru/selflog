// 期間の画面のグラフ：棒・折れ線・カレンダー
import { diffDays } from '../lib/dayKey';
import { lineSeries, niceTicks, paceDiffText } from '../lib/lineChart';
import { COLORS, fmt, isMoney } from '../lib/display';
import type { DayStatus, PeriodResult, PeriodTarget } from '../lib/period';

const WEEKDAYS = ['月', '火', '水', '木', '金', '土', '日'];

export const amount = (t: { key: string | null; unit: string }, n: number) => (isMoney(t) ? `¥${fmt(n)}` : `${fmt(n)}${t.unit}`);

const STATUS_WORD = (reach: boolean): Record<DayStatus, string> => ({
  ok: reach ? '達成' : '目標内',
  ng: reach ? '届かず' : '超過',
  missing: '未記録',
  today: '今日',
  future: '',
});

/** 棒の上に出す短い数（1万以上は「1.2万」） */
function shortNum(v: number): string {
  if (v >= 10000) return `${Math.round((v / 10000) * 10) / 10}万`;
  return fmt(v);
}

/**
 * 日ごとの量の棒グラフ（折れ線と同じ目盛り・同じ見た目）。タップでその日を開く。
 * - 棒ごとに、その日の目標の黒い短い線（休日の目標が違う日はその高さ）。どのターゲットも同じ形
 * - 上限型で目標を超えた日は、目標までを青、超えた分をオレンジで積む
 * - 到達型で届かなかった日は薄い青。今日（途中）は薄い青。未記録は点線の枠。まだ来ていない日は目標の線だけ
 * - 週は棒の上に量を小さく出す（月は混むので出さない）
 */
export function BarChart({
  result,
  target,
  today,
  onOpenDay,
}: {
  result: PeriodResult;
  target: PeriodTarget;
  today: string;
  onOpenDay: (day: string) => void;
}) {
  const days = result.days;
  const n = days.length;
  const many = n > 7;
  const reach = target.kind === 'reach';
  const maxY = Math.max(1, ...days.map((d) => (d.status === 'future' || d.status === 'missing' ? 0 : d.used)), ...days.map((d) => d.dailyGoal)) * 1.08;
  const ticks = niceTicks(maxY);
  const top = ticks[ticks.length - 1] || 1;
  const colW = (W - PAD.l - PAD.r) / n;
  const barW = Math.min(many ? colW - 2 : colW * 0.56, 30);
  const cx = (i: number) => PAD.l + colW * (i + 0.5);
  const py = (v: number) => PAD.t + (H - PAD.t - PAD.b) * (1 - Math.min(v, top) / top);
  const words = STATUS_WORD(reach);
  // 量の数字は棒のすぐ上。目標の線と重なるときだけ、線の上に逃がす
  const valueY = (used: number, goal: number) => {
    const y = py(used) - 5;
    const g = py(goal);
    // 文字の高さは約10。文字の帯（y−10〜y）が線（g）にかかるなら、線の上に出す
    return y >= g - 2 && y - 10 <= g + 2 ? g - 5 : y;
  };
  return (
    <figure className="line-chart bar-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${target.name}の日ごとの量`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={py(t)} y2={py(t)} className="lc-grid" />
            <text x={PAD.l - 6} y={py(t) + 3.5} textAnchor="end" className="lc-tick">
              {tickLabel(t)}
            </text>
          </g>
        ))}
        <text x={PAD.l - 6} y={PAD.t - 7} textAnchor="end" className="lc-unit">
          {isMoney(target) ? '円' : target.unit}
        </text>
        {days.map((d, i) => {
          const x = cx(i) - barW / 2;
          const base = py(0);
          const shown = d.status !== 'future' && d.status !== 'missing';
          const over = !reach && shown && d.used > d.dailyGoal && d.dailyGoal > 0;
          const fill = d.status === 'today' ? '#93B4FF' : reach && d.status === 'ng' ? '#93B4FF' : COLORS.accent;
          const blueTop = over ? py(d.dailyGoal) : py(d.used);
          const r = many ? 1.5 : 4;
          const tappable = d.status !== 'future' && diffDays(today, d.day) <= 30;
          return (
            <g
              key={d.day}
              className={`bar-col ${tappable ? 'tap' : ''}`}
              role={tappable ? 'button' : undefined}
              aria-label={`${d.day} ${d.status === 'missing' ? '未記録' : d.status === 'future' ? '' : `${amount(target, d.used)} ${words[d.status]}`}（目標 ${amount(target, d.dailyGoal)}）`}
              onClick={tappable ? () => onOpenDay(d.day) : undefined}
            >
              {/* タップしやすいように、列全体を押せるようにする */}
              <rect x={cx(i) - colW / 2} y={PAD.t} width={colW} height={H - PAD.t - PAD.b} fill="transparent" />
              {shown && d.used > 0 && (
                <path
                  d={`M${x},${base} V${blueTop + r} Q${x},${blueTop} ${x + r},${blueTop} H${x + barW - r} Q${x + barW},${blueTop} ${x + barW},${blueTop + r} V${base} Z`}
                  fill={fill}
                />
              )}
              {over && <rect x={x} y={py(d.used)} width={barW} height={Math.max(1, py(d.dailyGoal) - py(d.used))} rx={r} fill={COLORS.over} />}
              {d.status === 'missing' && (
                <rect x={x + 1} y={py(d.dailyGoal * 0.3)} width={barW - 2} height={base - py(d.dailyGoal * 0.3)} rx={r} className="bc-missing" />
              )}
              {d.dailyGoal > 0 && <line x1={cx(i) - barW / 2 - 3} x2={cx(i) + barW / 2 + 3} y1={py(d.dailyGoal)} y2={py(d.dailyGoal)} className="bc-goal" />}
              {!many && shown && d.used > 0 && (
                <text x={cx(i)} y={valueY(d.used, d.dailyGoal)} textAnchor="middle" className={`bc-value ${over ? 'over' : ''}`}>
                  {shortNum(d.used)}
                </text>
              )}
              {(!many || (i + 1) % 5 === 0 || i === 0 || d.day === today) && (
                <text x={cx(i)} y={H - 5} textAnchor="middle" className={`lc-tick ${d.off ? 'off' : ''} ${d.day === today ? 'today' : ''}`}>
                  {d.day === today ? (many ? '●' : '今日') : many ? Number(d.day.slice(8)) : WEEKDAYS[i]}
                </text>
              )}
            </g>
          );
        })}
        <line x1={PAD.l} x2={W - PAD.r} y1={py(0)} y2={py(0)} className="lc-axis" />
      </svg>
      <figcaption className="caption">
        <span className="lc-key"><i className="k-box" style={{ background: COLORS.accent }} />{reach ? '達成' : '目標内'}</span>
        {reach ? (
          <span className="lc-key"><i className="k-box" style={{ background: '#93B4FF' }} />届かず・今日（途中）</span>
        ) : (
          <>
            <span className="lc-key"><i className="k-box" style={{ background: COLORS.over }} />超えた分</span>
            <span className="lc-key"><i className="k-box" style={{ background: '#93B4FF' }} />今日（途中）</span>
          </>
        )}
        <span className="lc-key"><i className="k-goal" />その日の目標</span>
        <span className="lc-key"><i className="k-missing" />未記録</span>
        <span className="lc-key sub">タップでその日を開く</span>
      </figcaption>
    </figure>
  );
}

const W = 340;
const H = 190;
const PAD = { l: 46, r: 8, t: 18, b: 20 };

/** 縦軸の数字：大きい数は「1.5万」のように短く */
function tickLabel(v: number): string {
  if (v >= 10000) return `${Math.round((v / 10000) * 10) / 10}万`;
  return fmt(v);
}

/**
 * 積み上げの折れ線：期間の始まり（0）からの合計（青い線）が、期間の目標（横の点線）に対してどこまで来たか。
 * 薄い斜線は「期間の終わりにちょうど目標になるペース」。点は日ごとに1つ、その日の終わりの位置に置くので、
 * 点が斜線より上なら目安より多い・下なら少ない。今日の点は途中なので白抜き。上限型は目標を超えたらオレンジ。
 * 下に凡例と、目安線との差の一言（上限型は余裕／使いすぎ、到達型は先行／遅れ）。
 */
export function LineChart({ result, target, today }: { result: PeriodResult; target: PeriodTarget; today: string }) {
  const s = lineSeries(result, today);
  const maxY = Math.max(result.goal, ...s.points.map((p) => p.y), 1) * 1.04;
  const ticks = niceTicks(maxY);
  const top = ticks[ticks.length - 1] || 1;
  const px = (x: number) => PAD.l + ((W - PAD.l - PAD.r) * x) / s.n;
  const py = (v: number) => PAD.t + (H - PAD.t - PAD.b) * (1 - v / top);
  const path = s.points.map((p, i) => `${i ? 'L' : 'M'}${px(p.x).toFixed(1)},${py(p.y).toFixed(1)}`).join(' ');
  const last = s.points[s.points.length - 1];
  const overGoal = target.kind === 'cap' && last.y > result.goal;
  const color = overGoal ? COLORS.over : COLORS.accent;
  const many = s.n > 7;
  const diff = paceDiffText(s, result, target);

  return (
    <figure className="line-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${target.name}の積み上げ ${amount(target, last.y)}（目標 ${amount(target, result.goal)}）`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={py(t)} y2={py(t)} className="lc-grid" />
            <text x={PAD.l - 6} y={py(t) + 3.5} textAnchor="end" className="lc-tick">
              {tickLabel(t)}
            </text>
          </g>
        ))}
        <text x={PAD.l - 6} y={PAD.t - 7} textAnchor="end" className="lc-unit">
          {isMoney(target) ? '円' : target.unit}
        </text>
        {/* 日の区切り（各日の終わり）に薄い縦線。点はこの線の上に乗る */}
        {result.days.map((d, i) => (
          <line key={`v${d.day}`} x1={px(i + 1)} x2={px(i + 1)} y1={PAD.t} y2={py(0)} className="lc-vgrid" />
        ))}
        {/* 横軸の文字は、その日の点（日の終わり）の真下 */}
        {result.days.map((d, i) =>
          !many || (i + 1) % 5 === 0 || i === 0 ? (
            <text key={d.day} x={px(i + 1)} y={H - 5} textAnchor="middle" className={`lc-tick ${d.off ? 'off' : ''}`}>
              {many ? Number(d.day.slice(8)) : WEEKDAYS[i]}
            </text>
          ) : null,
        )}
        <polyline points={[0, ...result.pace].map((v, i) => `${px(i).toFixed(1)},${py(v).toFixed(1)}`).join(' ')} fill="none" className="lc-pace" />
        <line x1={PAD.l} x2={W - PAD.r} y1={py(result.goal)} y2={py(result.goal)} className="lc-goal" />
        <text x={W - PAD.r} y={py(result.goal) - 5} textAnchor="end" className="lc-label">
          目標 {amount(target, result.goal)}
        </text>
        <path d={path} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {s.points.slice(1).map((p, i) =>
          p.x === s.todayX ? (
            <circle key={i} cx={px(p.x)} cy={py(p.y)} r={many ? 3.5 : 4.5} fill="#fff" stroke={color} strokeWidth="2.5" />
          ) : (
            <circle key={i} cx={px(p.x)} cy={py(p.y)} r={many ? 2 : 3} fill={color} />
          ),
        )}
      </svg>
      <figcaption className="caption">
        <span className="lc-key">
          <i className="k-line" style={{ background: color }} />
          積み上げ {amount(target, last.y)}
        </span>
        <span className="lc-key">
          <i className="k-pace" />
          目安（終わりにちょうど目標）
        </span>
        {diff && <span className={`lc-diff ${diff.tone === 'behind' ? 'tone-over' : 'tone-accent'}`}>{diff.text}</span>}
      </figcaption>
    </figure>
  );
}

/** 月のカレンダー（○目標内・×超過・未記録）。タップでその日を開く */
export function Calendar({
  result,
  target,
  today,
  from,
  onOpenDay,
}: {
  result: PeriodResult;
  target: PeriodTarget;
  today: string;
  from: string;
  onOpenDay: (day: string) => void;
}) {
  const firstDow = (new Date(`${from}T00:00:00Z`).getUTCDay() + 6) % 7;
  const words = STATUS_WORD(target.kind === 'reach');
  return (
    <div className="calendar" aria-label="カレンダー">
      {WEEKDAYS.map((w) => (
        <span key={w} className="cal-dow">
          {w}
        </span>
      ))}
      {Array.from({ length: firstDow }, (_, i) => (
        <span key={`b${i}`} />
      ))}
      {result.days.map((d) => (
        <button
          key={d.day}
          type="button"
          className={`cal-cell ${d.status} ${target.kind === 'reach' ? 'reach' : ''}`}
          disabled={d.status === 'future' || diffDays(today, d.day) > 30}
          onClick={() => onOpenDay(d.day)}
          aria-label={`${d.day} ${words[d.status]}`}
        >
          <span className="d">{Number(d.day.slice(8))}</span>
          <span className="m">{{ ok: '○', ng: target.kind === 'reach' ? '△' : '×', missing: '未', today: '今日', future: '' }[d.status]}</span>
        </button>
      ))}
    </div>
  );
}
