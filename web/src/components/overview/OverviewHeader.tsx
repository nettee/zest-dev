import { Button } from '@cloudflare/kumo/components/button';
import { ArrowsClockwiseIcon, FolderSimpleIcon } from '@phosphor-icons/react';
import { formatCompactTime, formatDateTime, shortenPath } from '../../lib/format';
import { BrandMark } from '../BrandMark';
import { ThemeToggle } from '../ThemeToggle';

export function OverviewHeader({
  roots,
  generatedAt,
  loading,
  isDark,
  onRefresh,
  onToggleTheme
}: {
  roots: string[];
  generatedAt: string | null;
  loading: boolean;
  isDark: boolean;
  onRefresh: () => void;
  onToggleTheme: () => void;
}) {
  return (
    <header className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <a
          href="/"
          className="shrink-0 rounded-[9px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kumo-brand focus-visible:ring-offset-2 focus-visible:ring-offset-kumo-canvas"
          aria-label="Zest Dev Dashboard home"
        >
          <BrandMark className="h-9 w-9 shadow-xs" />
        </a>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <h1 className="m-0 text-xl font-bold tracking-tight text-kumo-strong sm:text-[22px]">
              Zest Dev
            </h1>
            <span className="text-sm font-medium text-kumo-subtle">Dashboard</span>
          </div>
          {roots.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {roots.map(root => (
                <span
                  key={root}
                  title={root}
                  className="inline-flex max-w-full items-center gap-1 rounded-md border border-kumo-line bg-kumo-base px-2 py-0.5 font-mono text-[11px] text-kumo-subtle"
                >
                  <FolderSimpleIcon size={12} className="shrink-0 opacity-75" aria-hidden="true" />
                  <span className="truncate">{shortenPath(root)}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
        {generatedAt && (
          <span
            className="text-xs text-kumo-subtle tabular-nums"
            title={`Scanned ${formatDateTime(generatedAt)}`}
          >
            <span className="hidden sm:inline">Scanned {formatDateTime(generatedAt)}</span>
            <span className="sm:hidden">Updated {formatCompactTime(generatedAt)}</span>
          </span>
        )}
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="secondary"
            shape="square"
            size="sm"
            disabled={loading}
            onClick={onRefresh}
            title="Refresh (r)"
            aria-label="Refresh workspace"
            icon={
              <ArrowsClockwiseIcon
                size={15}
                className={loading ? 'animate-spin' : undefined}
              />
            }
          />
          <ThemeToggle isDark={isDark} onToggle={onToggleTheme} size="sm" />
        </div>
      </div>
    </header>
  );
}
