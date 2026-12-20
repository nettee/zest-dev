import { CheckIcon } from '@phosphor-icons/react';
import { Fragment, useMemo, type ReactNode } from 'react';
import { parseMarkdown, type InlineNode, type MarkdownBlock } from '../lib/markdown';

function renderInline(nodes: InlineNode[], keyPrefix: string): ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}-${index}`;
    switch (node.type) {
      case 'text':
        return <Fragment key={key}>{node.text}</Fragment>;
      case 'code':
        return <code key={key}>{node.text}</code>;
      case 'strong':
        return <strong key={key}>{renderInline(node.children, key)}</strong>;
      case 'em':
        return <em key={key}>{renderInline(node.children, key)}</em>;
      case 'link':
        return (
          <a
            key={key}
            href={node.href}
            {...(node.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          >
            {renderInline(node.label, key)}
          </a>
        );
    }
  });
}

function renderBlock(block: MarkdownBlock, index: number): ReactNode {
  const key = `md-${index}`;
  switch (block.type) {
    case 'heading': {
      const content = renderInline(block.children, key);
      if (block.level === 1) return <h1 key={key}>{content}</h1>;
      if (block.level === 2) return <h2 key={key}>{content}</h2>;
      if (block.level === 3) return <h3 key={key}>{content}</h3>;
      return <h4 key={key}>{content}</h4>;
    }
    case 'paragraph':
      return (
        <p key={key}>
          {block.lines.map((line, li) => (
            <Fragment key={`${key}-l-${li}`}>
              {li > 0 && <br />}
              {renderInline(line, `${key}-l-${li}`)}
            </Fragment>
          ))}
        </p>
      );
    case 'code':
      return (
        <pre key={key} data-lang={block.language ?? undefined}>
          <code>{block.code}</code>
        </pre>
      );
    case 'blockquote':
      return (
        <blockquote key={key}>
          {block.lines.map((line, li) => (
            <Fragment key={`${key}-q-${li}`}>
              {li > 0 && <br />}
              {renderInline(line, `${key}-q-${li}`)}
            </Fragment>
          ))}
        </blockquote>
      );
    case 'hr':
      return <hr key={key} />;
    case 'ul':
      return (
        <ul key={key}>
          {block.items.map((item, ii) => {
            if (item.checked === undefined) {
              return <li key={`${key}-i-${ii}`}>{renderInline(item.children, `${key}-i-${ii}`)}</li>;
            }
            return (
              <li key={`${key}-i-${ii}`} className="zest-md-check">
                <span
                  aria-hidden="true"
                  className={`mt-1 inline-grid h-3.5 w-3.5 shrink-0 place-items-center rounded-[3px] border ${
                    item.checked
                      ? 'border-emerald-500 bg-emerald-500 text-white dark:border-emerald-400 dark:bg-emerald-400 dark:text-neutral-950'
                      : 'border-kumo-interact bg-kumo-base'
                  }`}
                >
                  {item.checked && <CheckIcon size={10} weight="bold" />}
                </span>
                <span>{renderInline(item.children, `${key}-i-${ii}`)}</span>
              </li>
            );
          })}
        </ul>
      );
    case 'ol':
      return (
        <ol key={key}>
          {block.items.map((item, ii) => (
            <li key={`${key}-o-${ii}`}>{renderInline(item, `${key}-o-${ii}`)}</li>
          ))}
        </ol>
      );
    case 'table':
      return (
        <div key={key} className="zest-table-wrap">
          <table>
            <thead>
              <tr>
                {block.headers.map((header, hi) => (
                  <th key={`${key}-h-${hi}`}>{renderInline(header, `${key}-h-${hi}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, ri) => (
                <tr key={`${key}-r-${ri}`}>
                  {row.map((cell, ci) => (
                    <td key={`${key}-r-${ri}-c-${ci}`}>
                      {renderInline(cell, `${key}-r-${ri}-c-${ci}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

export function MarkdownView({
  content,
  compact = false
}: {
  content: string | null | undefined;
  compact?: boolean;
}) {
  const blocks = useMemo(() => parseMarkdown(content ?? ''), [content]);

  if (blocks.length === 0) {
    return <p className="m-0 text-xs text-kumo-subtle">No content.</p>;
  }

  return (
    <div className={compact ? 'zest-markdown zest-markdown-compact' : 'zest-markdown'}>
      {blocks.map(renderBlock)}
    </div>
  );
}
