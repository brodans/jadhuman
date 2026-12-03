import { Check } from 'lucide-react';

interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
  /** Label aksesibel (dipakai saat checkbox tidak dibungkus <label> teks). */
  'aria-label'?: string;
}

/**
 * Checkbox kustom (bukan tampilan bawaan browser).
 * Markup input tetap ada agar aksesibel & bisa dioperasikan keyboard,
 * tetapi seluruh tampilan visual digambar sendiri.
 */
export default function Checkbox({ checked, onChange, disabled, className = '', ...rest }: CheckboxProps) {
  return (
    <span
      className={`relative inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[6px] border-[1.5px] transition-all duration-150 focus-within:ring-2 focus-within:ring-blue-500/40 ${
        checked
          ? 'border-blue-600 bg-blue-600 text-white shadow-sm shadow-blue-600/25'
          : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800'
      } ${disabled ? 'cursor-not-allowed opacity-50' : ''} ${className}`}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={event => onChange(event.target.checked)}
        aria-label={rest['aria-label']}
        className="peer absolute inset-0 z-10 m-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
      />
      <Check
        aria-hidden="true"
        strokeWidth={3.5}
        className={`pointer-events-none relative h-3 w-3 transition-all duration-150 ${checked ? 'scale-100 opacity-100' : 'scale-75 opacity-0'}`}
      />
    </span>
  );
}
