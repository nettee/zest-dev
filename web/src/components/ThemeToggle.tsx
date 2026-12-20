import { Button } from '@cloudflare/kumo/components/button';
import { MoonIcon, SunIcon } from '@phosphor-icons/react';

export function ThemeToggle({
  isDark,
  onToggle,
  size = 'sm'
}: {
  isDark: boolean;
  onToggle: () => void;
  size?: 'xs' | 'sm' | 'base';
}) {
  const label = isDark ? 'Switch to light mode' : 'Switch to dark mode';
  return (
    <Button
      type="button"
      variant="secondary"
      shape="square"
      size={size}
      onClick={onToggle}
      title={label}
      aria-label={label}
      icon={isDark ? <SunIcon size={15} weight="duotone" /> : <MoonIcon size={15} weight="duotone" />}
    />
  );
}
