import { LOGO_PATHS } from './logoPaths';

interface AppLogoProps {
  className?: string;
  title?: string;
}

export default function AppLogo({ className = 'w-10 h-10', title = 'JADHUMAN' }: AppLogoProps) {
  return (
    <svg
      viewBox="0 0 1254 1254"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={title}
      className={className}
    >
      <defs>
        <linearGradient id="jdh-gLeft" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#2B7BD0" />
          <stop offset="55%" stopColor="#1F8FB8" />
          <stop offset="100%" stopColor="#1EA7A3" />
        </linearGradient>
        <linearGradient id="jdh-gRight" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2B7BD0" />
          <stop offset="40%" stopColor="#1EA7A3" />
          <stop offset="72%" stopColor="#35A86A" />
          <stop offset="100%" stopColor="#F2B632" />
        </linearGradient>
        <linearGradient id="jdh-gSwoosh" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1EA7A3" />
          <stop offset="45%" stopColor="#35A86A" />
          <stop offset="100%" stopColor="#F2B632" />
        </linearGradient>
      </defs>
      <path fill="url(#jdh-gLeft)" d={LOGO_PATHS.left} />
      <path fill="url(#jdh-gRight)" d={LOGO_PATHS.right} />
      <path fill="url(#jdh-gSwoosh)" d={LOGO_PATHS.swoosh} />
    </svg>
  );
}
