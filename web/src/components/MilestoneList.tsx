import { CheckCircleIcon, CircleIcon } from '@phosphor-icons/react';
import type { Milestone } from '../types/dashboard';

export function MilestoneList({ milestones }: { milestones: Milestone[] }) {
  if (milestones.length === 0) {
    return (
      <p className="m-0 text-xs text-kumo-subtle">
        No milestones defined in frontmatter.
      </p>
    );
  }

  return (
    <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
      {milestones.map((milestone, index) => (
        <li
          key={`${index}-${milestone.name}`}
          className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 text-[13px] transition-colors ${
            milestone.done
              ? 'border-kumo-hairline bg-kumo-recessed/70 text-kumo-subtle'
              : 'border-kumo-line bg-kumo-base text-kumo-default'
          }`}
        >
          {milestone.done ? (
            <CheckCircleIcon
              size={16}
              weight="fill"
              className="mt-0.5 shrink-0 text-emerald-500 dark:text-emerald-400"
              aria-hidden="true"
            />
          ) : (
            <CircleIcon
              size={16}
              weight="regular"
              className="mt-0.5 shrink-0 text-kumo-subtle"
              aria-hidden="true"
            />
          )}
          <span className={milestone.done ? 'leading-snug' : 'font-medium leading-snug'}>
            {milestone.name}
          </span>
        </li>
      ))}
    </ul>
  );
}
