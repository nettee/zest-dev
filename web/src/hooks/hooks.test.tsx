import { act, render, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useKeyboardShortcuts } from './useKeyboardShortcuts';
import { useTheme } from './useTheme';
import { useViewMode } from './useViewMode';

function dispatchStorageEvent(key: string, newValue: string | null) {
  window.dispatchEvent(new StorageEvent('storage', { key, newValue }));
}

function ShortcutHarness({
  onSearch,
  onRefresh
}: {
  onSearch?: () => void;
  onRefresh?: () => void;
}) {
  useKeyboardShortcuts({ onSearch, onRefresh });
  return (
    <div>
      <input aria-label="search input" />
      <textarea aria-label="notes area" />
      <select aria-label="sort select">
        <option value="default">Default</option>
      </select>
      <div contentEditable data-testid="editable" />
    </div>
  );
}

describe('useTheme', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-mode');
  });

  it('reads initial theme from document data-mode attribute when present', () => {
    document.documentElement.setAttribute('data-mode', 'dark');
    const { result } = renderHook(() => useTheme());

    expect(result.current.theme).toBe('dark');
    expect(result.current.isDark).toBe(true);
    expect(document.documentElement.getAttribute('data-theme')).toBe('kumo');
    expect(localStorage.getItem('zest-dashboard-theme')).toBe('dark');
  });

  it('reads initial theme from localStorage and toggles DOM + storage', () => {
    localStorage.setItem('zest-dashboard-theme', 'dark');
    const { result } = renderHook(() => useTheme());

    expect(result.current.theme).toBe('dark');

    act(() => {
      result.current.toggleTheme();
    });
    expect(result.current.theme).toBe('light');
    expect(result.current.isDark).toBe(false);
    expect(document.documentElement.getAttribute('data-theme')).toBe('kumo');
    expect(document.documentElement.getAttribute('data-mode')).toBe('light');
    expect(localStorage.getItem('zest-dashboard-theme')).toBe('light');
  });

  it('syncs theme on matching StorageEvent and ignores unrelated keys', () => {
    const { result } = renderHook(() => useTheme());
    expect(result.current.theme).toBe('light');

    act(() => {
      dispatchStorageEvent('other-key', 'dark');
    });
    expect(result.current.theme).toBe('light');

    act(() => {
      dispatchStorageEvent('zest-dashboard-theme', 'dark');
    });
    expect(result.current.theme).toBe('dark');
    expect(document.documentElement.getAttribute('data-mode')).toBe('dark');
  });
});

describe('useViewMode', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('reads initial mode, falls back unknown values to projects, and persists updates', () => {
    localStorage.setItem('zest-dashboard-view-mode', 'unexpected');
    const { result } = renderHook(() => useViewMode());

    expect(result.current.viewMode).toBe('projects');

    act(() => {
      result.current.setViewMode('timeline');
    });
    expect(result.current.viewMode).toBe('timeline');
    expect(localStorage.getItem('zest-dashboard-view-mode')).toBe('timeline');
  });

  it('syncs view mode on matching StorageEvent', () => {
    const { result } = renderHook(() => useViewMode());
    expect(result.current.viewMode).toBe('projects');

    act(() => {
      dispatchStorageEvent('other-key', 'timeline');
    });
    expect(result.current.viewMode).toBe('projects');

    act(() => {
      dispatchStorageEvent('zest-dashboard-view-mode', 'timeline');
    });
    expect(result.current.viewMode).toBe('timeline');
  });
});

describe('useKeyboardShortcuts', () => {
  it('triggers onSearch on / with preventDefault and onRefresh on r', () => {
    const onSearch = vi.fn();
    const onRefresh = vi.fn();
    render(<ShortcutHarness onSearch={onSearch} onRefresh={onRefresh} />);

    const searchEvent = new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true });
    document.dispatchEvent(searchEvent);
    expect(searchEvent.defaultPrevented).toBe(true);
    expect(onSearch).toHaveBeenCalledTimes(1);

    const refreshEvent = new KeyboardEvent('keydown', { key: 'r', bubbles: true, cancelable: true });
    document.dispatchEvent(refreshEvent);
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('ignores shortcuts when modifier keys are pressed', () => {
    const onSearch = vi.fn();
    const onRefresh = vi.fn();
    render(<ShortcutHarness onSearch={onSearch} onRefresh={onRefresh} />);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: '/', ctrlKey: true, bubbles: true }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '/', metaKey: true, bubbles: true }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', altKey: true, bubbles: true }));
    expect(onSearch).not.toHaveBeenCalled();
    expect(onRefresh).not.toHaveBeenCalled();
  });

  it('ignores shortcuts targeting or focused inside editable elements', () => {
    const onSearch = vi.fn();
    const onRefresh = vi.fn();
    const { getByLabelText, getByTestId } = render(
      <ShortcutHarness onSearch={onSearch} onRefresh={onRefresh} />
    );

    const input = getByLabelText('search input');
    const textarea = getByLabelText('notes area');
    const select = getByLabelText('sort select');
    const editable = getByTestId('editable');
    Object.defineProperty(editable, 'isContentEditable', { value: true });

    for (const el of [input, textarea, select, editable]) {
      el.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }));
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', bubbles: true }));
    }

    input.focus();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', bubbles: true }));

    expect(onSearch).not.toHaveBeenCalled();
    expect(onRefresh).not.toHaveBeenCalled();
  });
});
