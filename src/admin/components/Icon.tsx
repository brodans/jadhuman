import { ICONS, type IconName } from '../data/icons';

const SIZES = { xs: 12, sm: 14, md: 16, lg: 18, xl: 20, '2xl': 24, '3xl': 30 };

type Props = { name: IconName; size?: keyof typeof SIZES | number; className?: string };

/** Ikon Material Design yang sama dengan web admin Jathilan. */
export default function Icon({ name, size = 'md', className = '' }: Props) {
  const pixels = typeof size === 'number' ? size : SIZES[size];
  return (
    <svg viewBox="0 0 24 24" width={pixels} height={pixels} fill="currentColor" aria-hidden="true" className={`inline-block shrink-0 align-middle ${name === 'loading' ? 'animate-spin' : ''} ${className}`}>
      <path d={ICONS[name]} />
    </svg>
  );
}
