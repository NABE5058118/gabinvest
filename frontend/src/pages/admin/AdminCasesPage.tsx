import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Trash2, Image } from 'lucide-react';
import { adminApi, getErrorMessage } from '@utils/adminApi';
import ErrorState from '@components/ErrorState';
import Header from '@components/Header';
import ConfirmModal from '@components/ConfirmModal';
import StatusBadge from '@components/StatusBadge';
import StatusFilter from '@components/StatusFilter';
import Pagination from '@components/Pagination';
import styles from '@styles/AdminCases.module.css';

const PAGE_SIZE = 5;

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
      const { data } = await adminApi.get('/api/admin/cases', {
        params: {
          page: targetPage,
          limit: PAGE_SIZE,
          ...(statusFilter ? { status: statusFilter } : {}),
        },
      });
      const nextTotal = Number(data.total) || 0;
      setItems(data.cases);
      setTotal(nextTotal);
      if (data.cases.length === 0 && targetPage > 1 && nextTotal > 0) {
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
      await adminApi.delete(`/api/admin/cases/${id}`);
      setItems((prev) => prev.filter((i) => i.id !== id));
      window.dispatchEvent(new Event('cases:refresh'));
      setToast({ type: 'success', message: 'Кейс удалён' });
      if (items.length <= 1 && page > 1) {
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
      await adminApi.patch(`/api/admin/cases/${id}/status`, { status });
      window.dispatchEvent(new Event('cases:refresh'));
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
      <Header title="Кейсы" />

      <div className={styles.content}>
        <div className={styles.toolbar}>
          <button className={styles.addBtn} onClick={() => navigate('/admin/cases/new')}>
            <Plus size={20} strokeWidth={2} style={{ marginRight: 8 }} />
            Добавить кейс
          </button>

          <StatusFilter
            variant="moderation"
            value={statusFilter}
            onChange={handleStatusFilterChange}
          />
        </div>

        {loading && <div className={styles.empty}>Загрузка...</div>}
        {error && <ErrorState title="Не удалось загрузить кейсы" onRetry={() => fetchItems(page)} />}
        {toast && (
          <div className={toast.type === 'success' ? styles.toastSuccess : styles.toastError} role="status" aria-live="polite">
            {toast.message}
          </div>
        )}
        {!loading && !error && items.length === 0 && (
          <div className={styles.empty}>Нет кейсов</div>
        )}
        {items.map((item) => (
          <div key={item.id} className={styles.item}>
            <div className={styles.itemHeader}>
              <div className={styles.itemTitle}>{item.title}</div>
              <StatusBadge status={item.status} variant="moderation" onChange={(status) => handleStatusChange(item.id, status)} />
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
        message="Вы действительно хотите удалить кейс? Это действие нельзя отменить."
        confirmLabel="Удалить"
        loading={deleteLoading}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
