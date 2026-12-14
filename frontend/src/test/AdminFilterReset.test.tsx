import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AdminCasesPage from '@pages/admin/AdminCasesPage';
import AdminObjectsPage from '@pages/admin/AdminObjectsPage';
import LeadsPage from '@pages/LeadsPage';
import { adminApi } from '@utils/adminApi';

vi.mock('@components/Header', () => ({ default: () => null }));
vi.mock('@utils/adminApi', () => ({ adminApi: { get: vi.fn() }, getErrorMessage: vi.fn() }));

function CurrentSearch() {
  const { search } = useLocation();
  return <output aria-label="Параметры URL">{search}</output>;
}

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe.each([
  { path: '/admin/object', Page: AdminObjectsPage, endpoint: '/api/admin/objects', data: [] },
  { path: '/admin/cases', Page: AdminCasesPage, endpoint: '/api/admin/cases', data: { cases: [], total: 0 } },
  { path: '/admin/leads', Page: LeadsPage, endpoint: '/api/leads', data: [] },
])('Сброс фильтров на $path', ({ path, Page, endpoint, data }) => {
  it.each(['missing', ''])('удаляет q="%s" и отменяет отложенный поиск', async (query) => {
    vi.mocked(adminApi.get).mockResolvedValue({ data, headers: {} });

    render(
      <MemoryRouter initialEntries={[`${path}?q=${query}&status=draft&sort=createdAt_asc&page=2&extra=keep`]}>
        <Page />
        <CurrentSearch />
      </MemoryRouter>
    );

    const reset = await screen.findByRole('button', { name: 'Сбросить фильтры' });
    vi.useFakeTimers();
    const search = screen.getByRole('searchbox');
    fireEvent.change(search, { target: { value: 'pending' } });
    await act(async () => {
      fireEvent.click(reset);
    });

    expect(search).toHaveValue('');
    expect(screen.getByLabelText('Параметры URL')).toHaveTextContent(/^\?extra=keep$/);

    await act(async () => vi.runOnlyPendingTimersAsync());

    expect(screen.getByLabelText('Параметры URL')).toHaveTextContent(/^\?extra=keep$/);
    expect(vi.mocked(adminApi.get)).toHaveBeenLastCalledWith(endpoint, {
      params: { page: 1, limit: expect.any(Number), sort: 'createdAt_desc' },
    });
  });
});
