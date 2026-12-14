import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Trash2, Upload } from 'lucide-react';
import { adminApi, getErrorMessage } from '@utils/adminApi';
import { normalizeOfferFileName } from '@utils/filename';
import ErrorState from '@components/ErrorState';
import Header from '@components/Header';
import ConfirmModal from '@components/ConfirmModal';
import StatusBadge from '@components/StatusBadge';
import StatusFilter from '@components/StatusFilter';
import Pagination from '@components/Pagination';
import styles from '@styles/AdminObjects.module.css';

const PAGE_SIZE = 5;

type ObjectItem = {
  id: string;
  title: string;
  type: string;
  price?: number | null;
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
  moderation?: { status: string };
};

export default function AdminObjectsPage() {
  const [items, setItems] = useState<ObjectItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const navigate = useNavigate();

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const fetchItems = useCallback(async (targetPage: number) => {
    try {
      setLoading(true);
      setError(null);
      const { data, headers } = await adminApi.get('/api/admin/objects', {
        params: {
          page: targetPage,
          limit: PAGE_SIZE,
          ...(statusFilter ? { status: statusFilter } : {}),
        },
      });
      const totalFromHeader = Number(headers['x-total-count']);
      const nextTotal = Number.isFinite(totalFromHeader) ? totalFromHeader : data.length;
      setItems(data);
      setTotal(nextTotal);
      if (data.length === 0 && targetPage > 1 && nextTotal > 0) {
        setPage(targetPage - 1);
        return;
      }
      setPage(targetPage);
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Ошибка загрузки'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchItems(page);
  }, [fetchItems, page]);

  const handleStatusFilterChange = (value: string) => {
    setStatusFilter(value);
    setPage(1);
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
      setItems((prev) => prev.filter((i) => i.id !== id));
      window.dispatchEvent(new Event('objects:refresh'));
      setToast({ type: 'success', message: 'Объект удалён' });
      const isLastItemOnPage = items.length <= 1;
      if (isLastItemOnPage && page > 1) {
        setPage(page - 1);
      } else {
        await fetchItems(page);
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Ошибка удаления'));
      setToast({ type: 'error', message: 'Ошибка удаления' });
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleStatusChange = async (id: string, status: string) => {
    try {
      await adminApi.patch(`/api/admin/objects/${id}/moderation`, { status });
      window.dispatchEvent(new Event('objects:refresh'));
      setToast({ type: 'success', message: 'Статус обновлён' });
      const leavesCurrentFilter = Boolean(statusFilter) && status !== statusFilter;
      if (leavesCurrentFilter && items.length <= 1 && page > 1) {
        setPage(page - 1);
      } else {
        await fetchItems(page);
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Не удалось обновить статус'));
    }
  };

  return (
    <div className={styles.page}>
      <Header title="Объекты" />

      <div className={styles.content}>
        <div className={styles.toolbar}>
          <button className={styles.addBtn} onClick={() => navigate('/admin/objects/new')}>
            <Plus size={20} strokeWidth={2} style={{ marginRight: 8 }} />
            Добавить объект
          </button>
          <StatusFilter
            variant="moderation"
            value={statusFilter}
            onChange={handleStatusFilterChange}
          />
        </div>

        {loading && <div className={styles.empty}>Загрузка...</div>}
        {error && <ErrorState title="Не удалось загрузить объекты" onRetry={() => fetchItems(page)} />}
        {toast && (
          <div className={toast.type === 'success' ? styles.toastSuccess : styles.toastError} role="status" aria-live="polite">
            {toast.message}
          </div>
        )}
        {!loading && !error && items.length === 0 && (
          <div className={styles.empty}>Нет объектов</div>
        )}
        {items.map((item) => (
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
              {item.type} • {item.location} • {item.price !== undefined && item.price !== null ? `${item.price.toLocaleString('ru-RU')} ₽` : 'Цена по запросу'}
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

        <Pagination
          page={page}
          totalPages={totalPages}
          total={total}
          disabled={loading}
          onChange={setPage}
        />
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
