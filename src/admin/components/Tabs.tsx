import type { IconName } from '../data/icons';
import Icon from './Icon';

/** Deretan tab bergaris bawah. */
export default function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { value: T; label: string; icon?: IconName }[]; value: T; onChange: (value: T) => void }) {
  return (
    <div className="mb-5 overflow-x-auto border-b border-slate-200 px-3 dark:border-slate-700"><div role="tablist" className="flex gap-6">
      {tabs.map(tab => <button key={tab.value} type="button" role="tab" aria-selected={tab.value === value} onClick={() => onChange(tab.value)} className={`whitespace-nowrap border-b-2 px-1 py-3 text-sm font-medium transition-colors ${tab.value === value ? 'border-primary-500 text-primary-600 dark:text-primary-400' : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400'}`}>{tab.icon && <Icon name={tab.icon} className="mr-1" />}{tab.label}</button>)}
    </div></div>
  );
}
