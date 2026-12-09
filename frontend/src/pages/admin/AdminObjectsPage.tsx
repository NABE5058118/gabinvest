import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Trash2, Upload } from 'lucide-react';
import { adminApi, getErrorMessage } from '@utils/adminApi';
import { normalizeOfferFileName } from '@utils/filename';
import ErrorState from '@components/ErrorState';
import Header from '@components/Header';
import ConfirmModal from '@components/ConfirmModal';
import StatusBadge from '@components/StatusBadge';
import StatusFilter from '@components/StatusFilter';
import styles from '@styles/AdminObjects.module.css';

type ObjectItem = {
  id: string;
  title: string;
  type: string;
  price: number;
  yieldPercent: number;
  location: string;
  city?: string;
  area: number;
  roi?: number;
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
  const navigate = useNavigate();

  const fetchItems = async () => {
    try {
      setLoading(true);
      const all: ObjectItem[] = [];
      for (let page = 1; page <= 10000; page += 1) {
        const { data } = await adminApi.get('/api/admin/objects', { params: { page, limit: 50 } });
        all.push(...data);
        if (data.length < 50) break;
      }
      setItems(all);
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Ошибка загрузки'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchItems();
  }, []);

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
      setToast({ type: 'success', message: 'Объект удалён' });
      window.dispatchEvent(new Event('objects:refresh'));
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
      setItems((prev) => prev.map((i) => i.id === id ? { ...i, moderation: { ...i.moderation, status } } : i));
      window.dispatchEvent(new Event('objects:refresh'));
      setToast({ type: 'success', message: 'Статус обновлён' });
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Не удалось обновить статус'));
    }
  };

  const filteredItems = items.filter(
    (item) => !statusFilter || item.moderation?.status === statusFilter
  );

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
            onChange={setStatusFilter}
          />
        </div>

        {loading && <div className={styles.empty}>Загрузка...</div>}
        {error && <ErrorState title="Не удалось загрузить объекты" onRetry={fetchItems} />}
        {toast && (
          <div className={toast.type === 'success' ? styles.toastSuccess : styles.toastError} role="status" aria-live="polite">
            {toast.message}
          </div>
        )}
        {!loading && !error && filteredItems.length === 0 && (
          <div className={styles.empty}>Нет объектов</div>
        )}
        {filteredItems.map((item) => (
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
              Площадь: {item.area} м² • Доходность: {item.yieldPercent}%
            </div>
        {item.offerFileName && (
          <div className={styles.itemMeta}>КП: {normalizeOfferFileName(item.offerFileName)}</div>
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
                КП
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
