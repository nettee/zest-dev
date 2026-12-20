import { Button } from '@cloudflare/kumo/components/button';
import { ArchiveIcon, ArrowCounterClockwiseIcon } from '@phosphor-icons/react';
import type { MouseEvent } from 'react';

export function ArchiveIconButton({
  archived,
  label,
  busy = false,
  size = 'sm',
  className = '',
  onClick
}: {
  archived: boolean;
  label: string;
  busy?: boolean;
  size?: 'xs' | 'sm' | 'base';
  className?: string;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  const actionText = archived ? `Unarchive ${label}` : `Archive ${label}`;
  const hoverTone = archived
    ? 'hover:text-kumo-link hover:ring-kumo-info/40'
    : 'hover:text-kumo-warning hover:ring-kumo-warning/40';

  return (
    <Button
      type="button"
      variant="ghost"
      shape="square"
      size={size}
      loading={busy}
      disabled={busy}
      onClick={onClick}
      title={archived ? 'Unarchive' : 'Archive'}
      aria-label={actionText}
      className={`text-kumo-subtle ring-1 ring-transparent transition-colors ${hoverTone} ${className}`}
      icon={
        archived ? (
          <ArrowCounterClockwiseIcon size={size === 'xs' ? 13 : 15} />
        ) : (
          <ArchiveIcon size={size === 'xs' ? 13 : 15} />
        )
      }
    />
  );
}
