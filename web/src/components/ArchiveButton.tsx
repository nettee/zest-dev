import { Button } from '@cloudflare/kumo/components/button';
import { DropdownMenu } from '@cloudflare/kumo/components/dropdown';
import {
  ArchiveIcon,
  ArrowCounterClockwiseIcon,
  DotsThreeIcon
} from '@phosphor-icons/react';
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

export function ArchiveActionMenu({
  archived,
  entityType,
  busy = false,
  variant = 'secondary',
  size = 'sm',
  onToggle
}: {
  archived: boolean;
  entityType: 'task' | 'routine' | 'project';
  busy?: boolean;
  variant?: 'secondary' | 'ghost';
  size?: 'xs' | 'sm' | 'base';
  onToggle: () => void;
}) {
  const triggerLabel =
    entityType === 'project'
      ? 'Project actions'
      : entityType === 'routine'
        ? 'Routine actions'
        : 'Task actions';
  const itemLabel = archived ? `Unarchive ${entityType}` : `Archive ${entityType}`;

  return (
    <DropdownMenu>
      <DropdownMenu.Trigger
        disabled={busy}
        render={
          <Button
            type="button"
            variant={variant}
            shape="square"
            size={size}
            loading={busy}
            disabled={busy}
            title={triggerLabel}
            aria-label={triggerLabel}
            className={variant === 'ghost' ? 'text-kumo-subtle hover:text-kumo-strong' : undefined}
            icon={<DotsThreeIcon size={16} weight="bold" />}
          />
        }
      />
      <DropdownMenu.Portal>
        <DropdownMenu.Positioner align="end" sideOffset={6} className="z-60">
          <DropdownMenu.Popup className="min-w-40">
            <DropdownMenu.Item
              icon={archived ? ArrowCounterClockwiseIcon : ArchiveIcon}
              disabled={busy}
              onClick={onToggle}
              className={`cursor-pointer text-[13px] font-medium ${
                archived
                  ? 'text-kumo-link data-highlighted:bg-kumo-info-tint data-highlighted:text-kumo-link'
                  : 'text-kumo-warning data-highlighted:bg-kumo-warning-tint data-highlighted:text-kumo-warning'
              }`}
            >
              {itemLabel}
            </DropdownMenu.Item>
          </DropdownMenu.Popup>
        </DropdownMenu.Positioner>
      </DropdownMenu.Portal>
    </DropdownMenu>
  );
}
