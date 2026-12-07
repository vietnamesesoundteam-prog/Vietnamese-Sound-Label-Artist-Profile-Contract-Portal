import React, { useMemo } from 'react';

const WAVE_CONFIGS: Array<[number, number, number, number, 'pk' | 'sk', number, number, number]> = [
  [0.2, 60, 2, 0, 'pk', 70, 0, 9],
  [0.4, 80, 3, 1.7, 'sk', 55, 1, 11],
  [0.6, 70, 2, 3.1, 'pk', 90, 0, 13],
  [0.8, 90, 3, 4.4, 'sk', 65, 1, 10],
];

export const BackgroundWaves: React.FC = () => {
  const waves = useMemo(() => {
    return WAVE_CONFIGS.map(([y, a, k, p, color, speed, reverse, bob]) => {
      let path = 'M0,1000';
      for (let x = 0; x <= 2880; x += 30) {
        path += ` L${x},${(y * 1000 + a * Math.sin((6.2832 * k * x) / 1440 + p)).toFixed(1)}`;
      }
      return {
        areaPath: `${path} L2880,1000Z`,
        linePath: path.replace('M0,1000 L', 'M'),
        color,
        speed,
        reverse,
        bob,
      };
    });
  }, []);

  return (
    <div className="vsl-bg" aria-hidden="true">
      <svg width="0" height="0" style={{ position: 'absolute' }}>
        <defs>
          <linearGradient id="vsl-gpk" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--pk)', stopOpacity: 0.42 }} />
            <stop offset="1" style={{ stopColor: 'var(--pk)', stopOpacity: 0 }} />
          </linearGradient>
          <linearGradient id="vsl-gsk" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--sk)', stopOpacity: 0.42 }} />
            <stop offset="1" style={{ stopColor: 'var(--sk)', stopOpacity: 0 }} />
          </linearGradient>
        </defs>
      </svg>

      {waves.map((w, idx) => (
        <svg
          key={idx}
          className="vsl-waves"
          viewBox="0 0 2880 1000"
          preserveAspectRatio="none"
          style={
            {
              '--s': `${w.speed}s`,
              '--b': `${w.bob}s`,
              '--r': w.reverse ? 'reverse' : 'normal',
            } as React.CSSProperties
          }
        >
          <path d={w.areaPath} style={{ fill: `url(#vsl-g${w.color})` }} />
          <path className="ln" d={w.linePath} style={{ stroke: `var(--${w.color})` }} />
        </svg>
      ))}
    </div>
  );
};
