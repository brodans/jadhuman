import { useId } from 'react';
import { LOGO_PATHS } from './logoPaths';

/** Lambang JADHUMAN di layar login: garisnya digambar, bidangnya terisi, lalu sesekali terkena kilau. */
export default function LoginEmblem({ busy }: { busy: boolean }) {
  const id = useId();
  const parts = Object.entries(LOGO_PATHS);
  return (
    <svg className="login-emblem" data-busy={busy} viewBox="120 130 1014 990" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-face`} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#dcebfa" />
        </linearGradient>
        <linearGradient id={`${id}-gold`} x1="0" y1="0" x2="1" y2="0.6">
          <stop offset="0" stopColor="#ffe9ae" />
          <stop offset="1" stopColor="#fcc000" />
        </linearGradient>
        <linearGradient id={`${id}-glint`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <clipPath id={`${id}-shape`}>
          {parts.map(([name, d]) => <path key={name} d={d} />)}
        </clipPath>
      </defs>
      {parts.map(([name, d]) => (
        <g key={name} className={`login-emblem-part login-emblem-${name}`}>
          <path className="login-emblem-fill" d={d} fill={`url(#${id}-${name === 'swoosh' ? 'gold' : 'face'})`} />
          <path className="login-emblem-line" d={d} pathLength={1} />
        </g>
      ))}
      <g clipPath={`url(#${id}-shape)`}>
        <rect className="login-emblem-glint" x="-500" y="0" width="420" height="1254" fill={`url(#${id}-glint)`} />
      </g>
    </svg>
  );
}
