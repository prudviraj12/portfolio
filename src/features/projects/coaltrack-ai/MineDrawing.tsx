import { DEEPEST, SHAFT, TUNNEL, type Mine } from './mine';
import { LIMIT } from './risk';
import styles from './MineDrawing.module.css';

/** The same mine as a drawing, for visitors without live 3D. It takes its numbers from the same place. */
export function MineDrawing({ mine, zones }: { mine: Mine; zones: readonly number[] }) {
  const { left, right, top, bottom } = mine;
  return (
    <svg
      className={styles.drawing}
      viewBox={`${left} ${top} ${right - left} ${bottom - top}`}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <pattern
          id="mine-hatch"
          width="3.4"
          height="3.4"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <path d="M0 0V3.400" stroke="#ff8a1f" strokeWidth="2" />
        </pattern>
      </defs>
      <path d={`M${left} 0H${right}V14L${left} 6Z`} fill="#4a3522" />
      <path d={`M${left} 6L${right} 14V58L${left} 46Z`} fill="#5d4a35" />
      <path d={`M${left} 46L${right} 58V100L${left} 86Z`} fill="#443d37" />
      <path d={`M${left} 86L${right} 100V104L${left} 90Z`} fill="#0d0d0f" />
      <path d={`M${left} 90L${right} 104V148L${left} 134Z`} fill="#51402e" />
      <path d={`M${left} 134L${right} 148V158L${left} 144Z`} fill="#0d0d0f" />
      <path d={`M${left} 144L${right} 158V${bottom}H${left}Z`} fill="#35322f" />
      <path d={`M${SHAFT - 6.6} -4H${SHAFT + 6.6}V${DEEPEST}H${SHAFT - 6.6}Z`} fill="#0f0c09" />
      {mine.levels.map((level) => (
        <g key={level.name}>
          <rect
            x={level.from}
            y={level.depth - TUNNEL}
            width={level.to - level.from}
            height={TUNNEL * 2}
            rx="2"
            fill="#0f0c09"
          />
          {Array.from({ length: Math.floor((level.to - level.from - 12) / 11) }, (_, i) => {
            const x = level.from + 8 + i * 11;
            return Math.abs(x - SHAFT) < 9 ? null : (
              <path
                key={i}
                d={`M${x} ${level.depth + 5.4}V${level.depth - 5.4}M${x - 5.5} ${level.depth - 5.4}H${x + 5.5}`}
                stroke="#7d5733"
                strokeWidth="1.200"
              />
            );
          })}
          <path
            d={`M${level.from + 1} ${level.depth + 5.6}H${level.to - 1}`}
            stroke="#8d8375"
            strokeWidth="0.500"
          />
        </g>
      ))}
      <path
        d={`M${SHAFT - 14} 0 ${SHAFT - 3} -36H${SHAFT + 3}L${SHAFT + 14} 0M${SHAFT - 10} -14H${SHAFT + 10}M${SHAFT - 7} -25H${SHAFT + 7}`}
        stroke="#9b8a70"
        strokeWidth="1.200"
        fill="none"
      />
      <circle cx={SHAFT} cy="-39" r="3.200" stroke="#9b8a70" strokeWidth="0.800" fill="none" />
      <path
        d={`M${SHAFT - 4.7} 0V${DEEPEST}M${SHAFT + 4.7} 0V${DEEPEST}`}
        stroke="#6f675b"
        strokeWidth="0.500"
      />
      {mine.areas.map((area, i) =>
        (zones[i] ?? 0) > LIMIT ? (
          <rect
            key={area.id}
            x={area.x - 20}
            y={mine.levels[area.level]!.depth - TUNNEL}
            width="40"
            height={TUNNEL * 2}
            fill="url(#mine-hatch)"
            opacity="0.750"
          />
        ) : null,
      )}
    </svg>
  );
}
