import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ArchiveIconButton } from './ArchiveButton';
import { HumanInTheLoopCard } from './HumanInTheLoopCard';
import { MarkdownView } from './MarkdownView';
import { MilestoneList } from './MilestoneList';
import { ProgressBar } from './ProgressBar';
import { ProgressMilestonesCard } from './ProgressMilestonesCard';
import { ThemeToggle } from './ThemeToggle';
import { WarningsBanner } from './WarningsBanner';

describe('ProgressBar', () => {
  it('renders clamped progress values and omits aria-valuenow when null', () => {
    const { rerender } = render(<ProgressBar value={-15} />);
    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuemin', '0');
    expect(bar).toHaveAttribute('aria-valuemax', '100');
    expect(bar).toHaveAttribute('aria-valuenow', '0');

    rerender(<ProgressBar value={145} />);
    expect(bar).toHaveAttribute('aria-valuenow', '100');

    rerender(<ProgressBar value={null} />);
    expect(bar).not.toHaveAttribute('aria-valuenow');
  });
});

describe('MilestoneList', () => {
  it('renders empty state when no milestones exist', () => {
    render(<MilestoneList milestones={[]} />);
    expect(screen.getByText('No milestones defined in frontmatter.')).toBeInTheDocument();
  });

  it('renders done and pending milestones', () => {
    render(
      <MilestoneList
        milestones={[
          { name: 'Design', done: true },
          { name: 'Verify', done: false }
        ]}
      />
    );
    expect(screen.getByText('Design')).toBeInTheDocument();
    expect(screen.getByText('Verify')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });
});

describe('WarningsBanner', () => {
  it('renders nothing when warnings list is empty', () => {
    const { container } = render(<WarningsBanner warnings={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders custom title and all warning items', () => {
    render(
      <WarningsBanner
        title="Custom alert"
        warnings={['Missing req.md', 'Invalid frontmatter']}
      />
    );
    expect(screen.getByText('Custom alert')).toBeInTheDocument();
    expect(screen.getByText('Missing req.md')).toBeInTheDocument();
    expect(screen.getByText('Invalid frontmatter')).toBeInTheDocument();
  });
});

describe('ThemeToggle', () => {
  it('updates accessible label based on theme and fires onToggle', async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    const { rerender } = render(<ThemeToggle isDark={false} onToggle={onToggle} />);

    const darkButton = screen.getByRole('button', { name: 'Switch to dark mode' });
    await user.click(darkButton);
    expect(onToggle).toHaveBeenCalledTimes(1);

    rerender(<ThemeToggle isDark={true} onToggle={onToggle} />);
    expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeInTheDocument();
  });
});

describe('ArchiveIconButton', () => {
  it('renders archive and unarchive labels, handles clicks, and disables when busy', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    const { rerender } = render(
      <ArchiveIconButton archived={false} label="task Demo" onClick={onClick} />
    );

    const archiveBtn = screen.getByRole('button', { name: 'Archive task Demo' });
    await user.click(archiveBtn);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(<ArchiveIconButton archived={true} label="task Demo" busy={true} onClick={onClick} />);
    const restoreBtn = screen.getByRole('button', { name: 'Unarchive task Demo' });
    expect(restoreBtn).toHaveAttribute('aria-disabled', 'true');
    expect(restoreBtn).toHaveAttribute('aria-busy', 'true');
  });
});

describe('MarkdownView', () => {
  it('renders fallback text for null or blank content', () => {
    const { rerender } = render(<MarkdownView content={null} />);
    expect(screen.getByText('No content.')).toBeInTheDocument();

    rerender(<MarkdownView content="   " />);
    expect(screen.getByText('No content.')).toBeInTheDocument();
  });

  it('renders markdown blocks and sanitizes unsafe links', () => {
    const md = [
      '# Heading One',
      '',
      '- [x] Completed item',
      '- [ ] Pending item',
      '',
      '```ts',
      'const value = 42;',
      '```',
      '',
      '| Col A | Col B |',
      '| --- | --- |',
      '| 1 | 2 |',
      '',
      'See [Docs](https://example.com) and [Bad](javascript:alert(1)).'
    ].join('\n');

    render(<MarkdownView content={md} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Heading One' })).toBeInTheDocument();
    expect(screen.getByText('Completed item')).toBeInTheDocument();
    expect(screen.getByText('Pending item')).toBeInTheDocument();
    expect(screen.getByText('const value = 42;')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Col A' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '2' })).toBeInTheDocument();

    const externalLink = screen.getByRole('link', { name: 'Docs' });
    expect(externalLink).toHaveAttribute('href', 'https://example.com');
    expect(externalLink).toHaveAttribute('target', '_blank');
    expect(externalLink).toHaveAttribute('rel', 'noopener noreferrer');

    const unsafeLink = screen.getByRole('link', { name: 'Bad' });
    expect(unsafeLink).toHaveAttribute('href', '#');
    expect(unsafeLink).not.toHaveAttribute('target');
  });
});

describe('ProgressMilestonesCard', () => {
  it('collapses by default and expands to show milestones and checklist count', async () => {
    const user = userEvent.setup();
    render(
      <ProgressMilestonesCard
        progress={71}
        milestones={[
          { name: 'Phase 1', done: true },
          { name: 'Phase 2', done: false }
        ]}
        checklist={{ done: 3, total: 4 }}
      />
    );

    expect(screen.getByText('71%')).toBeInTheDocument();
    expect(screen.getByText('1/2')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '71');
    expect(screen.queryByText('Phase 1')).not.toBeInTheDocument();
    expect(screen.queryByText('Checklist 3/4')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /71%/i }));
    expect(await screen.findByText('Phase 1')).toBeInTheDocument();
    expect(screen.getByText('Phase 2')).toBeInTheDocument();
    expect(screen.getByText('Checklist 3/4')).toBeInTheDocument();
  });

  it('handles null progress and empty milestones', () => {
    render(
      <ProgressMilestonesCard
        progress={null}
        milestones={[]}
        checklist={{ done: 0, total: 0 }}
      />
    );

    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getByText('No milestones')).toBeInTheDocument();
  });
});

describe('HumanInTheLoopCard', () => {
  it('renders calm empty state when there are no decisions or actions', () => {
    render(<HumanInTheLoopCard humanInTheLoop={{ decisions: [], actions: [] }} />);
    expect(screen.getByText('No pending decisions or actions')).toBeInTheDocument();
    expect(screen.queryByText('Needs Decision')).not.toBeInTheDocument();
    expect(screen.queryByText('Needs Action')).not.toBeInTheDocument();
  });

  it('renders decisions and actions with markdown content and count badges', () => {
    render(
      <HumanInTheLoopCard
        humanInTheLoop={{
          decisions: ['Approve [PR #2094](https://example.com/pr/2094) for `prod`.'],
          actions: ['Rotate `ORBIT_BUILD_TOKEN` in Forgejo settings.']
        }}
      />
    );

    expect(screen.getByText('1 Decision')).toBeInTheDocument();
    expect(screen.getByText('1 Action')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Needs Decision' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Needs Action' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'PR #2094' })).toHaveAttribute(
      'href',
      'https://example.com/pr/2094'
    );
    expect(screen.getByText('prod')).toBeInTheDocument();
    expect(screen.getByText('ORBIT_BUILD_TOKEN')).toBeInTheDocument();
  });

  it('renders only the non-empty section', () => {
    render(
      <HumanInTheLoopCard
        humanInTheLoop={{
          decisions: ['Pick rollout window.'],
          actions: []
        }}
      />
    );

    expect(screen.getByText('1 Decision')).toBeInTheDocument();
    expect(screen.queryByText('Needs Action')).not.toBeInTheDocument();
    expect(screen.getByText('Pick rollout window.')).toBeInTheDocument();
  });
});
