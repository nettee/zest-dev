import { progressTone } from '../lib/format';

export function ProgressBar({
  value,
  size = 'sm',
  className = ''
}: {
  value: number | null | undefined;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}) {
  const clamped = value === null || value === undefined ? 0 : Math.max(0, Math.min(100, value));
  const tone = progressTone(value);
  const heightClass = size === 'md' ? 'h-2.5' : size === 'xs' ? 'h-1.5' : 'h-2';
  const fillClass =
    tone === 'done'
      ? 'bg-emerald-500 dark:bg-emerald-400'
      : tone === 'active'
        ? 'bg-orange-500 dark:bg-orange-400'
        : 'bg-kumo-interact';

  return (
    <div
      className={`w-full overflow-hidden rounded-full bg-kumo-tint ${heightClass} ${className}`}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value === null || value === undefined ? undefined : clamped}
    >
      <div
        className={`h-full rounded-full transition-[width] duration-300 ease-out ${fillClass}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
