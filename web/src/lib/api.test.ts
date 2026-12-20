import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fetchOverview,
  fetchProjectDetail,
  fetchTaskDetail,
  postArchiveAction
} from './api';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

describe('api client', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('fetches overview with no-store cache', async () => {
    const payload = { generatedAt: '2026-12-20T10:00:00.000Z', roots: ['/ws'], summary: {}, projects: [] };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(payload));
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchOverview();
    expect(result).toEqual(payload);
    expect(fetchMock).toHaveBeenCalledWith('/api/overview', { cache: 'no-store' });
  });

  it('encodes task detail query flags for active and archived states', async () => {
    const payload = { project: { slug: 'alpha' }, task: { slug: 'task-1' } };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(payload))
      .mockResolvedValueOnce(jsonResponse(payload));
    vi.stubGlobal('fetch', fetchMock);

    await fetchTaskDetail({
      project: 'alpha',
      task: 'task 1',
      archived: false,
      projectArchived: false
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/task?project=alpha&task=task+1&archived=0&projectArchived=0',
      { cache: 'no-store' }
    );

    await fetchTaskDetail({
      project: 'alpha',
      task: 'task-1',
      archived: true,
      projectArchived: true
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/task?project=alpha&task=task-1&archived=1&projectArchived=1',
      { cache: 'no-store' }
    );
  });

  it('encodes project detail query flags', async () => {
    const payload = { project: { slug: 'alpha' }, agentsMd: '# Alpha' };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(payload))
      .mockResolvedValueOnce(jsonResponse(payload));
    vi.stubGlobal('fetch', fetchMock);

    await fetchProjectDetail({ project: 'alpha', archived: false });
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/project?project=alpha&archived=0',
      { cache: 'no-store' }
    );

    await fetchProjectDetail({ project: 'alpha', archived: true });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/project?project=alpha&archived=1',
      { cache: 'no-store' }
    );
  });

  it('posts JSON payloads to /api/archive and /api/unarchive', async () => {
    const responseBody = { ok: true, action: 'archive', type: 'task' };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(responseBody))
      .mockResolvedValueOnce(jsonResponse({ ...responseBody, action: 'unarchive' }));
    vi.stubGlobal('fetch', fetchMock);

    const archivePayload = {
      type: 'task' as const,
      project: 'alpha',
      task: 'task-1',
      projectArchived: false
    };
    const archiveResult = await postArchiveAction('archive', archivePayload);
    expect(archiveResult).toEqual(responseBody);
    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/archive', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(archivePayload)
    });

    const unarchivePayload = { type: 'project' as const, project: 'alpha' };
    await postArchiveAction('unarchive', unarchivePayload);
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/unarchive', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(unarchivePayload)
    });
  });

  it('surfaces JSON error messages and falls back to HTTP status for invalid or blank payloads', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: 'Target already exists' }, 409))
      .mockResolvedValueOnce(
        new Response('not-json', { status: 502, headers: { 'Content-Type': 'text/plain' } })
      )
      .mockResolvedValueOnce(jsonResponse({ error: '   ' }, 400));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchOverview()).rejects.toThrow('Target already exists');
    await expect(fetchProjectDetail({ project: 'alpha', archived: false })).rejects.toThrow(
      'HTTP 502'
    );
    await expect(
      postArchiveAction('archive', { type: 'project', project: 'alpha' })
    ).rejects.toThrow('HTTP 400');
  });
});
