import { CheckIcon } from '@phosphor-icons/react';
import { Fragment, useMemo, type ReactNode } from 'react';
import {
  isPreviewableMarkdownArtifact,
  parseInline,
  parseMarkdown,
  resolveTaskDocTab,
  type InlineNode,
  type ListItemNode,
  type MarkdownBlock
} from '../lib/markdown';
import type { DocumentTabKey } from '../types/dashboard';

function renderInline(
  nodes: InlineNode[],
  keyPrefix: string,
  onOpenDocTab?: (tab: DocumentTabKey) => void,
  onOpenArtifact?: (relativePath: string) => void
): ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}-${index}`;
    switch (node.type) {
      case 'text':
        return <Fragment key={key}>{node.text}</Fragment>;
      case 'code':
        return <code key={key}>{node.text}</code>;
      case 'br':
        return <br key={key} />;
      case 'strong':
        return (
          <strong key={key}>
            {renderInline(node.children, key, onOpenDocTab, onOpenArtifact)}
          </strong>
        );
      case 'em':
        return (
          <em key={key}>
            {renderInline(node.children, key, onOpenDocTab, onOpenArtifact)}
          </em>
        );
      case 'del':
        return (
          <del key={key}>
            {renderInline(node.children, key, onOpenDocTab, onOpenArtifact)}
          </del>
        );
      case 'link': {
        if (node.localPath) {
          const docTab = resolveTaskDocTab(node.localPath);
          if (docTab && onOpenDocTab) {
            return (
              <button
                type="button"
                key={key}
                onClick={() => onOpenDocTab(docTab)}
                title={node.localPath}
                className="zest-doc-link"
              >
                {renderInline(node.label, key, onOpenDocTab, onOpenArtifact)}
              </button>
            );
          }
          if (onOpenArtifact && isPreviewableMarkdownArtifact(node.localPath)) {
            const cleanPath = node.localPath.trim().replace(/[?#].*$/, '').replace(/^\.\//, '');
            return (
              <button
                type="button"
                key={key}
                onClick={() => onOpenArtifact(cleanPath)}
                title={cleanPath}
                className="zest-doc-link"
              >
                {renderInline(node.label, key, onOpenDocTab, onOpenArtifact)}
              </button>
            );
          }
          return (
            <span key={key} title={node.localPath} className="zest-local-ref">
              {renderInline(node.label, key, onOpenDocTab, onOpenArtifact)}
            </span>
          );
        }
        return (
          <a
            key={key}
            href={node.href}
            {...(node.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          >
            {renderInline(node.label, key, onOpenDocTab, onOpenArtifact)}
          </a>
        );
      }
    }
  });
}

function renderUnorderedList(
  items: ListItemNode[],
  keyPrefix: string,
  onOpenDocTab?: (tab: DocumentTabKey) => void,
  onOpenArtifact?: (relativePath: string) => void
): ReactNode {
  return (
    <ul key={keyPrefix}>
      {items.map((item, ii) => {
        const itemKey = `${keyPrefix}-i-${ii}`;
        const hasSubItems = Boolean(item.subItems && item.subItems.length > 0);
        if (item.checked === undefined) {
          return (
            <li key={itemKey}>
              {renderInline(item.children, itemKey, onOpenDocTab, onOpenArtifact)}
              {hasSubItems &&
                renderUnorderedList(item.subItems!, `${itemKey}-sub`, onOpenDocTab, onOpenArtifact)}
            </li>
          );
        }
        return (
          <li key={itemKey} className="zest-md-check">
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
            <div className="min-w-0 flex-1">
              <span>{renderInline(item.children, itemKey, onOpenDocTab, onOpenArtifact)}</span>
              {hasSubItems &&
                renderUnorderedList(item.subItems!, `${itemKey}-sub`, onOpenDocTab, onOpenArtifact)}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function renderBlock(
  block: MarkdownBlock,
  index: number,
  onOpenDocTab?: (tab: DocumentTabKey) => void,
  onOpenArtifact?: (relativePath: string) => void
): ReactNode {
  const key = `md-${index}`;
  switch (block.type) {
    case 'heading': {
      const content = renderInline(block.children, key, onOpenDocTab, onOpenArtifact);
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
              {renderInline(line, `${key}-l-${li}`, onOpenDocTab, onOpenArtifact)}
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
              {renderInline(line, `${key}-q-${li}`, onOpenDocTab, onOpenArtifact)}
            </Fragment>
          ))}
        </blockquote>
      );
    case 'hr':
      return <hr key={key} />;
    case 'ul':
      return renderUnorderedList(block.items, key, onOpenDocTab, onOpenArtifact);
    case 'ol':
      return (
        <ol key={key}>
          {block.items.map((item, ii) => (
            <li key={`${key}-o-${ii}`}>
              {renderInline(item, `${key}-o-${ii}`, onOpenDocTab, onOpenArtifact)}
            </li>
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
                  <th key={`${key}-h-${hi}`}>
                    {renderInline(header, `${key}-h-${hi}`, onOpenDocTab, onOpenArtifact)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, ri) => (
                <tr key={`${key}-r-${ri}`}>
                  {row.map((cell, ci) => (
                    <td key={`${key}-r-${ri}-c-${ci}`}>
                      {renderInline(cell, `${key}-r-${ri}-c-${ci}`, onOpenDocTab, onOpenArtifact)}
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

export function InlineMarkdown({
  text,
  className,
  onOpenDocTab,
  onOpenArtifact
}: {
  text: string;
  className?: string;
  onOpenDocTab?: (tab: DocumentTabKey) => void;
  onOpenArtifact?: (relativePath: string) => void;
}) {
  const nodes = useMemo(() => parseInline(text), [text]);
  return <span className={className}>{renderInline(nodes, 'inline', onOpenDocTab, onOpenArtifact)}</span>;
}

export function MarkdownView({
  content,
  compact = false,
  onOpenDocTab,
  onOpenArtifact
}: {
  content: string | null | undefined;
  compact?: boolean;
  onOpenDocTab?: (tab: DocumentTabKey) => void;
  onOpenArtifact?: (relativePath: string) => void;
}) {
  const blocks = useMemo(() => parseMarkdown(content ?? ''), [content]);

  if (blocks.length === 0) {
    return <p className="m-0 text-xs text-kumo-subtle">No content.</p>;
  }

  return (
    <div className={compact ? 'zest-markdown zest-markdown-compact' : 'zest-markdown'}>
      {blocks.map((block, index) => renderBlock(block, index, onOpenDocTab, onOpenArtifact))}
    </div>
  );
}
