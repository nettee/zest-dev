import { useEffect } from 'react';

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable;
}

export function useKeyboardShortcuts(handlers: {
  onSearch?: () => void;
  onRefresh?: () => void;
}): void {
  const { onSearch, onRefresh } = handlers;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditableElement(document.activeElement) || isEditableElement(event.target)) {
        return;
      }

      if (event.key === '/' && onSearch) {
        event.preventDefault();
        onSearch();
      } else if (event.key === 'r' && onRefresh) {
        onRefresh();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onSearch, onRefresh]);
}
