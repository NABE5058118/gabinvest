import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Image, Plus, Search, Trash2 } from 'lucide-react';
import { adminApi, getErrorMessage } from '@utils/adminApi';
import { useListQuery } from '@hooks/useListQuery';
import { useDebouncedSearchParam } from '@hooks/useDebouncedSearchParam';
import ErrorState from '@components/ErrorState';
import Header from '@components/Header';
import ConfirmModal from '@components/ConfirmModal';
import StatusBadge from '@components/StatusBadge';
import StatusFilter from '@components/StatusFilter';
import SearchInput from '@components/SearchInput';
import Toast, { type ToastMessage } from '@components/Toast';
import EmptyState from '@components/EmptyState';
import ListSkeleton from '@components/ListSkeleton';
import Pagination from '@components/Pagination';
import styles from '@styles/AdminCases.module.css';

const PAGE_SIZE = 5;
const DEFAULT_SORT = 'createdAt_desc';
const SORT_OPTIONS = [
  { value: 'createdAt_desc', label: 'Сначала новые' },
  { value: 'createdAt_asc', label: 'Сначала старые' },
  { value: 'title_asc', label: 'Название А–Я' },
  { value: 'price_desc', label: 'Цена: по убыванию' },
  { value: 'price_asc', label: 'Цена: по возрастанию' },
];

type CaseItem = {
  id: string;
  title: string;
  description?: string | null;
  location?: string | null;
  price?: number | null;
  imageBefore?: string | null;
  imageAfter?: string | null;
  status: string;
  images?: Array<{ id: string; url: string; sort: number }>;
  createdAt: string;
  updatedAt: string;
};

export default function AdminCasesPage() {
  const [items, setItems] = useState<CaseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const navigate = useNavigate();

  const { page, q, status: statusFilter, sort, setParams } = useListQuery({ sort: DEFAULT_SORT });
  const setSearchParam = useCallback(
    (value: string) => setParams({ q: value || null, page: null }),
    [setParams]
  );
  const search = useDebouncedSearchParam(q, setSearchParam);

  const [total, setTotal] = useState(0);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const fetchItems = useCallback(
    async (targetPage: number) => {
      try {
        setLoading(true);
        setError(null);
        const { data } = await adminApi.get('/api/admin/cases', {
          params: {
            page: targetPage,
            limit: PAGE_SIZE,
            sort,
            ...(statusFilter ? { status: statusFilter } : {}),
            ...(q ? { q } : {}),
          },
        });
        const nextTotal = Number(data.total) || 0;
        setItems(data.cases);
        setTotal(nextTotal);
        if (data.cases.length === 0 && targetPage > 1 && nextTotal > 0) {
          setParams({ page: targetPage - 1 });
        }
      } catch (err: unknown) {
        setError(getErrorMessage(err, 'Ошибка загрузки'));
      } finally {
        setLoading(false);
      }
    },
    [q, sort, statusFilter, setParams]
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchItems(page);
  }, [fetchItems, page]);

  const handleStatusFilterChange = (value: string) => {
    setParams({ status: value || null, page: null });
  };

  const handleSortChange = (value: string) => {
    setParams({ sort: value === DEFAULT_SORT ? null : value, page: null });
  };

  const resetFilters = () => {
    search.resetInput();
    setParams({ q: null, status: null, sort: null, page: null });
  };

  const requestDelete = (id: string) => {
    setDeleteTarget(id);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget;
    setDeleteTarget(null);
    setDeleteLoading(true);
    try {
      await adminApi.delete(`/api/admin/cases/${id}`);
      window.dispatchEvent(new Event('cases:refresh'));
      setToast({ type: 'success', message: 'Кейс удалён' });
      await fetchItems(page);
    } catch (err: unknown) {
      const message = getErrorMessage(err, 'Ошибка удаления');
      setError(message);
      setToast({ type: 'error', message });
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleStatusChange = async (id: string, status: string) => {
    try {
      await adminApi.patch(`/api/admin/cases/${id}/status`, { status });
      window.dispatchEvent(new Event('cases:refresh'));
      setToast({ type: 'success', message: 'Статус обновлён' });
      await fetchItems(page);
    } catch (err: unknown) {
      const message = getErrorMessage(err, 'Не удалось обновить статус');
      setError(message);
      setToast({ type: 'error', message });
    }
  };

  const hasFilters = Boolean(q || statusFilter || sort !== DEFAULT_SORT);

  return (
    <div className={styles.page}>
      <Header title="Кейсы" />

      <Toast toast={toast} onClose={() => setToast(null)} />

      <div className={styles.content}>
        <div className={styles.toolbar}>
          <button className={styles.addBtn} onClick={() => navigate('/admin/cases/new')}>
            <Plus size={20} strokeWidth={2} aria-hidden="true" />
            Добавить кейс
          </button>
          <SearchInput
            value={search.value}
            onChange={search.onChange}
            onClear={search.clear}
            placeholder="Название, адрес или описание"
            ariaLabel="Поиск кейсов"
          />
          <StatusFilter
            variant="moderation"
            value={statusFilter}
            onChange={handleStatusFilterChange}
          />
          <select
            className={styles.filterSelect}
            value={sort}
            onChange={(e) => handleSortChange(e.target.value)}
            aria-label="Сортировка кейсов"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>

        {loading && <ListSkeleton count={PAGE_SIZE} />}
        {error && (
          <ErrorState
            title="Не удалось загрузить кейсы"
            description={error}
            onRetry={() => fetchItems(page)}
          />
        )}
        {!loading && !error && items.length === 0 && (
          hasFilters ? (
            <EmptyState
              title="Ничего не найдено"
              description="Измените поисковый запрос или сбросьте фильтры."
              icon={<Search size={28} strokeWidth={1.6} />}
              action={<button type="button" onClick={resetFilters}>Сбросить фильтры</button>}
            />
          ) : (
            <EmptyState
              title="Пока нет кейсов"
              description="Добавьте первый кейс, чтобы он появился в разделе «Кейсы»."
              icon={<Image size={28} strokeWidth={1.6} />}
              action={
                <button type="button" onClick={() => navigate('/admin/cases/new')}>
                  Добавить кейс
                </button>
              }
            />
          )
        )}

        {!loading && !error && items.map((item) => (
          <div key={item.id} className={styles.item}>
            <div className={styles.itemHeader}>
              <div className={styles.itemTitle}>{item.title}</div>
              <StatusBadge
                status={item.status}
                variant="moderation"
                onChange={(status) => handleStatusChange(item.id, status)}
              />
            </div>
            {item.location && <div className={styles.itemMeta}>{item.location}</div>}
            {item.price !== null && item.price !== undefined && (
              <div className={styles.itemMeta}>
                {item.price.toLocaleString('ru-RU')} ₽
              </div>
            )}
            <div className={styles.itemImages}>
              {item.imageBefore && (
                <img
                  src={item.imageBefore}
                  alt={`До: ${item.title}`}
                  className={styles.thumb}
                  onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                />
              )}
              {item.imageAfter && (
                <img
                  src={item.imageAfter}
                  alt={`После: ${item.title}`}
                  className={styles.thumb}
                  onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                />
              )}
              {(item.images && item.images.length > 0) && item.images.map((img) => (
                <img key={img.id} src={img.url} alt={item.title} className={styles.thumb} />
              ))}
              {!item.imageBefore && !item.imageAfter && (!item.images || item.images.length === 0) && (
                <div className={styles.placeholderThumb}>
                  <Image size={24} strokeWidth={1} color="#ccc" />
                </div>
              )}
            </div>
            <div className={styles.itemActions}>
              <button
                className={styles.actionBtn}
                onClick={() => navigate(`/admin/cases/${item.id}`)}
              >
                Редактировать
              </button>
              <button
                className={`${styles.actionBtn} ${styles.dangerAction}`}
                onClick={() => requestDelete(item.id)}
                aria-label="Удалить кейс"
              >
                <Trash2 size={16} strokeWidth={2} />
              </button>
            </div>
          </div>
        ))}

        {!loading && !error && (
          <Pagination
            page={page}
            totalPages={totalPages}
            total={total}
            disabled={loading}
            onChange={(nextPage) => setParams({ page: nextPage > 1 ? nextPage : null })}
          />
        )}
      </div>

      <ConfirmModal
        open={!!deleteTarget}
        message="Вы действительно хотите удалить кейс? Это действие нельзя отменить."
        confirmLabel="Удалить"
        loading={deleteLoading}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
