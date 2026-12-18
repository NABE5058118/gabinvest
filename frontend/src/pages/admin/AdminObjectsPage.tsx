import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LayoutGrid, Plus, Search, Trash2, Upload } from 'lucide-react';
import { adminApi, getErrorMessage } from '@utils/adminApi';
import { normalizeOfferFileName } from '@utils/filename';
import { getDealTypeLabel, getObjectOldPriceLabel, getObjectPriceLabel } from '@utils/objectPrice';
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
import styles from '@styles/AdminObjects.module.css';

const PAGE_SIZE = 5;
const DEFAULT_SORT = 'createdAt_desc';
const SORT_OPTIONS = [
  { value: 'createdAt_desc', label: 'Сначала новые' },
  { value: 'createdAt_asc', label: 'Сначала старые' },
  { value: 'title_asc', label: 'Название А–Я' },
  { value: 'price_desc', label: 'Цена: по убыванию' },
  { value: 'price_asc', label: 'Цена: по возрастанию' },
];

type ObjectItem = {
  id: string;
  title: string;
  type: string;
  price?: number | null;
  oldPrice?: number | null;
  priceLabel?: string | null;
  oldPriceLabel?: string | null;
  pricePerSqm?: number | null;
  oldPricePerSqm?: number | null;
  pricePerSqmMin?: number | null;
  oldPricePerSqmMin?: number | null;
  dealType?: 'sale' | 'rent';
  location: string;
  city?: string;
  area?: number | null;
  paybackYears?: number | null;
  description?: string;
  offerFileUrl?: string;
  offerFileName?: string;
  image?: string;
  images?: Array<{ id: string; url: string; sort: number }>;
  isHot?: boolean;
  moderation?: { status: string };
};

export default function AdminObjectsPage() {
  const [items, setItems] = useState<ObjectItem[]>([]);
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
        const { data, headers } = await adminApi.get('/api/admin/objects', {
          params: {
            page: targetPage,
            limit: PAGE_SIZE,
            sort,
            ...(statusFilter ? { status: statusFilter } : {}),
            ...(q ? { q } : {}),
          },
        });
        const totalFromHeader = Number(headers['x-total-count']);
        const nextTotal = Number.isFinite(totalFromHeader) ? totalFromHeader : data.length;
        setItems(data);
        setTotal(nextTotal);
        if (data.length === 0 && targetPage > 1 && nextTotal > 0) {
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
      await adminApi.delete(`/api/admin/objects/${id}`);
      window.dispatchEvent(new Event('objects:refresh'));
      setToast({ type: 'success', message: 'Объект удалён' });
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
      await adminApi.patch(`/api/admin/objects/${id}/moderation`, { status });
      window.dispatchEvent(new Event('objects:refresh'));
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
      <Header title="Объекты" />

      <Toast toast={toast} onClose={() => setToast(null)} />

      <div className={styles.content}>
        <div className={styles.toolbar}>
          <button className={styles.addBtn} onClick={() => navigate('/admin/objects/new')}>
            <Plus size={20} strokeWidth={2} aria-hidden="true" />
            Добавить объект
          </button>
          <SearchInput
            value={search.value}
            onChange={search.onChange}
            onClear={search.clear}
            placeholder="Название, адрес или город"
            ariaLabel="Поиск объектов"
          />
          <StatusFilter
            variant="moderation"
            value={statusFilter}
            onChange={handleStatusFilterChange}
          />
          <select
            className={styles.sortSelect}
            value={sort}
            onChange={(e) => handleSortChange(e.target.value)}
            aria-label="Сортировка объектов"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>

        {loading && <ListSkeleton count={PAGE_SIZE} />}
        {error && (
          <ErrorState
            title="Не удалось загрузить объекты"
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
              title="Пока нет объектов"
              description="Добавьте первый объект, чтобы он появился в каталоге."
              icon={<LayoutGrid size={28} strokeWidth={1.6} />}
              action={
                <button type="button" onClick={() => navigate('/admin/objects/new')}>
                  Добавить объект
                </button>
              }
            />
          )
        )}
        {items.map((item) => (
          <div key={item.id} className={styles.item}>
            <div className={styles.itemHeader}>
              <div className={styles.itemTitle}>
                {item.isHot && <span className={styles.hotBadge} aria-label="Горячий объект">Горячий объект</span>}
                {item.title}
              </div>
              <StatusBadge
                status={item.moderation?.status || 'pending'}
                variant="moderation"
                onChange={(status) => handleStatusChange(item.id, status)}
              />
            </div>
            <div className={styles.itemMeta}>
              {item.type} • {item.location} •{' '}
              {(() => {
                const currentPrice = getObjectPriceLabel(item);
                const oldPrice = getObjectOldPriceLabel(item);
                return (
                  <span className={styles.priceGroup}>
                    {oldPrice && oldPrice !== currentPrice && (
                      <span className={styles.oldPrice}>{oldPrice}</span>
                    )}
                    <span>{currentPrice}</span>
                  </span>
                );
              })()}
            </div>
            {item.city && <div className={styles.itemMeta}>{item.city}</div>}
            <div className={styles.itemMeta}>
              Площадь: {item.area} м²
            </div>
        {item.offerFileName && (
          <div className={styles.itemMeta}>Презентация: {normalizeOfferFileName(item.offerFileName)}</div>
        )}
        <div className={styles.itemMeta}>
          {(item.images && item.images.length > 0 ? item.images : (item.image ? [{ id: 'legacy', url: item.image }] : [])).map((img) => (
            <img
              key={img.id}
              src={img.url}
              alt={item.title}
              className={styles.thumb}
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = 'none';
              }}
            />
          ))}
        </div>
            <div className={styles.itemActions}>
              <button
                className={styles.actionBtn}
                onClick={() => navigate(`/admin/objects/${item.id}`)}
              >
                Редактировать
              </button>
              <button
                className={styles.actionBtn}
                onClick={() => navigate(`/admin/objects/${item.id}/offer`)}
              >
                <Upload size={16} strokeWidth={2} style={{ marginRight: 4 }} />
                Презентация
              </button>
              <button
                className={`${styles.actionBtn} ${styles.dangerAction}`}
                onClick={() => requestDelete(item.id)}
                aria-label="Удалить объект"
              >
                <Trash2 size={16} strokeWidth={2} />
              </button>
            </div>
          </div>
        ))}

        {!loading && !error && items.map((item) => {
          const images = item.images && item.images.length > 0
            ? item.images
            : item.image
              ? [{ id: 'legacy', url: item.image }]
              : [];
          const visibleImages = images.slice(0, 4);
          const hiddenCount = images.length - visibleImages.length;

          return (
            <div key={item.id} className={styles.item}>
              <div className={styles.itemHeader}>
                <div className={styles.itemTitle}>{item.title}</div>
                <StatusBadge
                  status={item.moderation?.status || 'pending'}
                  variant="moderation"
                  onChange={(status) => handleStatusChange(item.id, status)}
                />
              </div>
              <div className={styles.itemMeta}>
                <span className={styles.dealType}>{getDealTypeLabel(item.dealType)}</span>
                {' • '}{item.type} • {item.location} •{' '}
                {(() => {
                  const currentPrice = getObjectPriceLabel(item);
                  const oldPrice = getObjectOldPriceLabel(item);
                  return (
                    <span className={styles.priceGroup}>
                      {oldPrice && oldPrice !== currentPrice && (
                        <span className={styles.oldPrice}>{oldPrice}</span>
                      )}
                      <span>{currentPrice}</span>
                    </span>
                  );
                })()}
              </div>
              {item.city && <div className={styles.itemMeta}>{item.city}</div>}
              <div className={styles.itemMeta}>
                Площадь: {item.area ?? '—'} м²
                {item.paybackYears !== undefined && item.paybackYears !== null
                  && ` • Окупаемость: ${item.paybackYears} лет`}
              </div>
              {item.offerFileName && (
                <div className={styles.itemMeta}>Презентация: {normalizeOfferFileName(item.offerFileName)}</div>
              )}
              {visibleImages.length > 0 && (
                <div className={styles.itemMeta}>
                  {visibleImages.map((img) => (
                    <img
                      key={img.id}
                      src={img.url}
                      alt={item.title}
                      className={styles.thumb}
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  ))}
                  {hiddenCount > 0 && <span className={styles.moreImages}>+{hiddenCount}</span>}
                </div>
              )}
              <div className={styles.itemActions}>
                <button
                  className={styles.actionBtn}
                  onClick={() => navigate(`/admin/objects/${item.id}`)}
                >
                  Редактировать
                </button>
                <button
                  className={styles.actionBtn}
                  onClick={() => navigate(`/admin/objects/${item.id}/offer`)}
                >
                  <Upload size={16} strokeWidth={2} style={{ marginRight: 4 }} />
                  Презентация
                </button>
                <button
                  className={`${styles.actionBtn} ${styles.dangerAction}`}
                  onClick={() => requestDelete(item.id)}
                  aria-label="Удалить объект"
                >
                  <Trash2 size={16} strokeWidth={2} />
                </button>
              </div>
            </div>
          );
        })}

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
        message="Вы действительно хотите удалить объект? Это действие нельзя отменить."
        confirmLabel="Удалить"
        loading={deleteLoading}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
