import { useState } from 'react';
import type { CategoryBreakdownItem } from '../types';
import { CATEGORY_EMOJI, formatYuanWithSymbol } from '../utils/format';

interface ComicPieChartProps {
  data: CategoryBreakdownItem[];
  totalSpentCents: number;
}

const PIE_COLORS = [
  'var(--pie-1)',
  'var(--pie-2)',
  'var(--pie-3)',
  'var(--pie-4)',
  'var(--pie-5)',
  'var(--pie-6)',
];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describePieSlice(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
): string {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle > 180 ? 1 : 0;
  return [
    `M ${cx} ${cy}`,
    `L ${start.x.toFixed(2)} ${start.y.toFixed(2)}`,
    `A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export function ComicPieChart({ data, totalSpentCents }: ComicPieChartProps) {
  const [selectedIndex, setSelectedIndex] = useState<number>(0);

  if (data.length === 0 || totalSpentCents <= 0) {
    return (
      <div className="comic-card p-6 text-center">
        <p className="font-display text-lg">暂无消费构成数据</p>
        <p className="text-xs text-[var(--ink-muted)] mt-1">记下一笔后，这里会画出漫画风消费饼图</p>
      </div>
    );
  }

  const safeIndex = selectedIndex < data.length ? selectedIndex : 0;
  const activeItem = data[safeIndex];

  const cx = 130;
  const cy = 130;
  const radius = 94;

  let currentAngle = 0;
  const slices = data.map((item, idx) => {
    const sweep = (item.amount_cents / totalSpentCents) * 360;
    const startAngle = currentAngle;
    const endAngle = currentAngle + sweep;
    const midAngle = startAngle + sweep / 2;
    currentAngle = endAngle;

    const midRad = ((midAngle - 90) * Math.PI) / 180;
    const popDistance = 12;
    const dx = Math.cos(midRad) * popDistance;
    const dy = Math.sin(midRad) * popDistance;

    return {
      item,
      idx,
      startAngle,
      endAngle,
      sweep,
      dx,
      dy,
      color: PIE_COLORS[idx % PIE_COLORS.length],
    };
  });

  return (
    <div className="comic-card p-4">
      <div className="flex items-center justify-between mb-2">
        <h3 className="font-display text-lg">月度消费饼图</h3>
        <span className="text-[11px] font-bold text-[var(--ink-muted)]">
          点击扇区弹出查看
        </span>
      </div>

      {/* 全填充 SVG 交互式漫画风饼图 */}
      <div className="flex flex-col items-center">
        <svg
          viewBox="0 0 260 260"
          className="w-60 h-60 select-none touch-manipulation overflow-visible"
          role="img"
          aria-label="月度分类消费饼图"
        >
          {/* 漫画底盘硬阴影 */}
          <circle cx={cx + 5} cy={cy + 5} r={radius} fill="var(--ink)" opacity="0.9" />

          {slices.map((slice) => {
            const isSelected = slice.idx === safeIndex;
            const transform = isSelected
              ? `translate(${slice.dx.toFixed(1)}px, ${slice.dy.toFixed(1)}px)`
              : 'translate(0px, 0px)';

            // 单个分类占 100% 时直接画整圆
            if (slice.sweep >= 359.9) {
              return (
                <g
                  key={slice.item.category}
                  style={{
                    transform,
                    transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                    cursor: 'pointer',
                  }}
                  onClick={() => setSelectedIndex(slice.idx)}
                >
                  <circle
                    cx={cx}
                    cy={cy}
                    r={radius}
                    fill={slice.color}
                    stroke="var(--ink)"
                    strokeWidth="2.5"
                  />
                </g>
              );
            }

            return (
              <g
                key={slice.item.category}
                style={{
                  transform,
                  transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                  cursor: 'pointer',
                }}
                onClick={() => setSelectedIndex(slice.idx)}
              >
                <path
                  d={describePieSlice(cx, cy, radius, slice.startAngle, slice.endAngle)}
                  fill={slice.color}
                  stroke="var(--ink)"
                  strokeWidth={isSelected ? '3' : '2.2'}
                  strokeLinejoin="round"
                />
              </g>
            );
          })}
        </svg>

        {/* 当前高亮扇区详情条 */}
        <div className="w-full mt-2 rounded-xl bg-[var(--card-hero)] border-2 border-[var(--ink)] px-3.5 py-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span
              className="w-4 h-4 rounded-full border-2 border-[var(--ink)] inline-block shrink-0"
              style={{ backgroundColor: PIE_COLORS[safeIndex % PIE_COLORS.length] }}
            />
            <span className="font-bold text-sm">
              {CATEGORY_EMOJI[activeItem.category]} {activeItem.category}
            </span>
            <span className="text-xs text-[var(--ink-muted)]">({activeItem.count}笔)</span>
          </div>
          <div className="text-right">
            <span className="font-hand text-xl font-bold mr-2">
              {formatYuanWithSymbol(activeItem.amount_cents)}
            </span>
            <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-[var(--card-bg)] border border-[var(--ink)]">
              {(activeItem.ratio * 100).toFixed(1)}%
            </span>
          </div>
        </div>

        {/* 分类图例网格（同样可点击联动弹出） */}
        <div className="w-full mt-3 grid grid-cols-2 gap-2">
          {slices.map((slice) => {
            const isSelected = slice.idx === safeIndex;
            return (
              <button
                key={slice.item.category}
                type="button"
                onClick={() => setSelectedIndex(slice.idx)}
                className={`px-2.5 py-2 rounded-xl border-2 border-[var(--ink)] flex items-center justify-between text-left transition-transform ${
                  isSelected
                    ? 'bg-[var(--card-sub)] -translate-y-0.5 shadow-[2px_2px_0_var(--ink)]'
                    : 'bg-[var(--card-bg)]'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-3 h-3 rounded-full border-[1.5px] border-[var(--ink)] shrink-0"
                    style={{ backgroundColor: slice.color }}
                  />
                  <span className="text-xs font-bold truncate">{slice.item.category}</span>
                </div>
                <span className="font-hand text-sm font-bold shrink-0">
                  {(slice.item.ratio * 100).toFixed(0)}%
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
