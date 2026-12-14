import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import CatalogPage from '@pages/CatalogPage';
import { AuthProvider } from '@context/AuthContext';
import { FavoritesProvider } from '@context/FavoritesContext';
import { api } from '@utils/api';

vi.mock('@utils/api', () => ({
  api: {
    get: vi.fn(),
    put: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
  },
  API_URL: 'http://localhost:3001',
  getErrorMessage: (err: unknown, fallback: string) =>
    (err as { response?: { data?: { error?: string } } })?.response?.data?.error ?? fallback,
}));

const getMock = api.get as unknown as {
  mockImplementation: (fn: (url: string) => Promise<unknown>) => void;
  mock: { calls: unknown[][] };
};

function renderCatalogPage() {
  return render(
    <MemoryRouter>
      <AuthProvider>
        <FavoritesProvider>
          <CatalogPage />
        </FavoritesProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
}

function lastObjectsUrl(): string {
  const urls = getMock.mock.calls
    .map((call) => String(call[0]))
    .filter((url) => url.includes('/api/objects'));
  return urls[urls.length - 1] ?? '';
}

describe('CatalogPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    getMock.mockImplementation((url: string) => {
      if (url.includes('/api/auth/me')) return Promise.reject(new Error('unauthorized'));
      if (url.includes('/api/objects')) {
        return Promise.resolve({
          data: { objects: [], total: 0, page: 1, totalPages: 1 },
        });
      }
      return Promise.resolve({ data: [] });
    });
  });

  it('filters the catalog by deal type from the main screen', async () => {
    const user = userEvent.setup();

    await act(async () => {
      renderCatalogPage();
    });

    expect(screen.getByRole('button', { name: 'Все' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Продажа' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Аренда' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Продажа' }));
    await waitFor(() => expect(lastObjectsUrl()).toContain('dealType=sale'));

    await user.click(screen.getByRole('button', { name: 'Аренда' }));
    await waitFor(() => expect(lastObjectsUrl()).toContain('dealType=rent'));

    await user.click(screen.getByRole('button', { name: 'Все' }));
    await waitFor(() => expect(lastObjectsUrl()).not.toContain('dealType='));
  });
});
