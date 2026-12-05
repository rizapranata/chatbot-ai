import { useId } from "react";
import type { Batch, InvestigationView } from "../contracts";
// Geometry ported from the supplied hydraulic-template.js; no scientific calculations here.
export function HydraulicJack({
  batch,
  reading,
}: {
  batch: Batch;
  reading: InvestigationView["reading"];
}) {
  const id = useId().replaceAll(":", ""),
    oil = `${id}-oil`,
    arrow = `${id}-arrow`;
  const w1 = Math.min(70, 22 + Math.sqrt(batch.a1!) * 5),
    w2 = Math.min(230, 50 + Math.sqrt(batch.a2!) * 2.5),
    p2 = 330 - Math.min(90, (batch.lift / 30) * 90),
    platform = p2 - 100;
  return (
    <svg
      viewBox="0 0 760 440"
      role="img"
      aria-label="Dongkrak: pengisap kecil dan besar, reservoir, pipa, manometer serta arah gaya"
    >
      <defs>
        <linearGradient id={oil}>
          <stop stopColor="#166b60" />
          <stop offset=".45" stopColor="#259687" />
          <stop offset="1" stopColor="#166b60" />
        </linearGradient>
        <marker
          id={arrow}
          viewBox="0 0 10 10"
          refX="5"
          refY="5"
          markerWidth="5"
          markerHeight="5"
          orient="auto"
        >
          <path d="M0 0L10 5L0 10z" fill="#19383e" />
        </marker>
      </defs>
      <rect y="420" width="760" height="20" fill="#244e50" opacity=".2" />
      <rect x="20" y="290" width="72" height="112" rx="6" fill="#7f9899" />
      <rect x="26" y="296" width="60" height="100" fill="#edf5f3" />
      <rect x="26" y="330" width="60" height="66" fill={`url(#${oil})`} />
      <rect x="86" y="372" width="474" height="30" rx="4" fill="#7f9899" />
      <rect x="86" y="378" width="474" height="18" fill={`url(#${oil})`} />
      {[125, 238].map((x) => (
        <g key={x}>
          <circle cx={x} cy="387" r="9" fill="white" stroke="#244e50" />
          <path d={`M${x - 4} 381 l9 6 l-9 6 z`} fill="#244e50" />
        </g>
      ))}
      <rect
        x={170 - w1 / 2 - 6}
        y="150"
        width={w1 + 12}
        height="252"
        rx="4"
        fill="#7f9899"
      />
      <rect x={170 - w1 / 2} y="150" width={w1} height="246" fill="#edf5f3" />
      <rect
        x={170 - w1 / 2}
        y="202"
        width={w1}
        height="194"
        fill={`url(#${oil})`}
      />
      <rect x={170 - w1 / 2} y="190" width={w1} height="12" fill="#244e50" />
      <path d="M170 130V190" stroke="#244e50" strokeWidth="8" />
      <path
        d="M142 126H198"
        stroke="#19383e"
        strokeWidth="10"
        strokeLinecap="round"
      />
      <path
        d="M170 50V110"
        stroke="#19383e"
        strokeWidth="4"
        markerEnd={`url(#${arrow})`}
      />
      <text x="185" y="80">
        F₁
      </text>
      <rect
        x={560 - w2 / 2 - 6}
        y="232"
        width={w2 + 12}
        height="170"
        rx="4"
        fill="#7f9899"
      />
      <rect x={560 - w2 / 2} y="232" width={w2} height="164" fill="#edf5f3" />
      <rect
        x={560 - w2 / 2}
        y={p2 + 14}
        width={w2}
        height={382 - p2}
        fill={`url(#${oil})`}
      />
      <rect x={560 - w2 / 2} y={p2} width={w2} height="14" fill="#244e50" />
      <rect
        x={560 - w2 * 0.17}
        y={platform}
        width={w2 * 0.34}
        height="100"
        fill="#244e50"
      />
      <rect
        x={560 - Math.max(w2 / 2 + 20, 70)}
        y={platform}
        width={Math.max(w2 + 40, 140)}
        height="11"
        fill="#e4c681"
        stroke="#19383e"
      />
      <rect
        x="530"
        y={platform - 45}
        width="60"
        height="45"
        rx="5"
        fill="#62747a"
      />
      <text x="560" y={platform - 18} textAnchor="middle" fill="white">
        5 kg
      </text>
      <path
        d={`M${560 + w2 / 2 + 26} ${p2 + 58}v-62`}
        stroke="#166b60"
        strokeWidth="4"
        markerEnd={`url(#${arrow})`}
      />
      <text x={560 + w2 / 2 + 16} y={p2 + 80}>
        F₂
      </text>
      {[318, 420].map((x, i) => (
        <g key={x}>
          <path d={`M${x} 330V378`} stroke="#244e50" strokeWidth="4" />
          <circle
            cx={x}
            cy="300"
            r="37"
            fill="white"
            stroke="#7f9899"
            strokeWidth="3"
          />
          <text x={x} y="295" textAnchor="middle" fontSize="13">
            p{i + 1}
          </text>
          <text x={x} y="314" textAnchor="middle" fontSize="11">
            {reading?.p1.toLocaleString("id-ID")} Pa
          </text>
        </g>
      ))}
      <text x="56" y="282" textAnchor="middle" fontSize="13">
        reservoir
      </text>
      <text x="213" y="228" fontSize="13">
        pengisap kecil
      </text>
      <text x="560" y="436" textAnchor="middle" fontSize="13">
        pengisap besar
      </text>
    </svg>
  );
}
export function ObservationGraph({ rows }: { rows: Batch["rows"] }) {
  if (!rows.length) return <p>Grafik muncul setelah pengamatan dicatat.</p>;
  const xmax = Math.max(...rows.map((r) => r.x)) * 1.1,
    ymax = Math.max(1, ...rows.map((r) => r.y)) * 1.1;
  return (
    <svg
      viewBox="0 0 580 240"
      role="img"
      aria-label="Grafik A2 dan F2 dari pengamatan tersimpan"
    >
      <path d="M70 15V195H560" fill="none" stroke="#62747a" />
      <text x="300" y="235" textAnchor="middle">
        A₂ (cm²)
      </text>
      <text x="10" y="15">
        F₂ (N)
      </text>
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i}>
          <text
            x={70 + (480 * i) / 4}
            y="215"
            textAnchor="middle"
            fontSize="12"
          >
            {((xmax * i) / 4).toFixed(0)}
          </text>
          <text x="60" y={199 - (170 * i) / 4} textAnchor="end" fontSize="12">
            {((ymax * i) / 4).toFixed(0)}
          </text>
        </g>
      ))}
      {rows.map((r) => (
        <circle
          key={r.x}
          cx={70 + (480 * r.x) / xmax}
          cy={195 - (170 * r.y) / ymax}
          r="5"
          fill="#166b60"
        >
          <title>
            A₂ {r.x} cm²; F₂ {r.y} N
          </title>
        </circle>
      ))}
    </svg>
  );
}
