import { Banner } from '@cloudflare/kumo/components/banner';
import { WarningCircleIcon } from '@phosphor-icons/react';

export function WarningsBanner({
  warnings,
  title = 'Alignment warnings'
}: {
  warnings: string[];
  title?: string;
}) {
  if (!warnings.length) return null;

  return (
    <Banner
      variant="alert"
      size="sm"
      icon={<WarningCircleIcon size={16} weight="fill" />}
      title={title}
      description={
        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
          {warnings.map((warning, index) => (
            <li key={`${index}-${warning}`}>{warning}</li>
          ))}
        </ul>
      }
    />
  );
}
