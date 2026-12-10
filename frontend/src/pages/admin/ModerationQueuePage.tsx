import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle, XCircle, Eye } from 'lucide-react';
import { adminApi, getErrorMessage } from '@utils/adminApi';
import ErrorState from '@components/ErrorState';
import styles from '@styles/ModerationQueue.module.css';
import Header from '@components/Header';
import Pagination from '@components/Pagination';

const PAGE_SIZE = 5;

type ModerationItem = {
  id: string;
  objectId: string;
  status: string;
  note?: string;
  moderatedAt?: string;
  object: {
    id: string;
    title: string;
    type: string;
    price: number;
    location: string;
    moderation?: { status: string };
  };
};

export default function ModerationQueuePage() {
  const [items, setItems] = useState<ModerationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('pending');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const navigate = useNavigate();

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const load = useCallback(async (targetPage: number) => {
    try {
      setLoading(true);
      setError(null);
      const { data, headers } = await adminApi.get('/api/admin/moderation/queue', {
        params: { status: statusFilter, page: targetPage, limit: PAGE_SIZE },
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
    void load(page);
  }, [load, page]);

  const handleFilterChange = (value: string) => {
    setStatusFilter(value);
    setPage(1);
  };

  const handleStatusUpdate = async (objectId: string, newStatus: string) => {
    try {
      await adminApi.patch(`/api/admin/objects/${objectId}/moderation`, { status: newStatus });
      window.dispatchEvent(new Event('objects:refresh'));
      if (items.length <= 1 && page > 1) {
        setPage(page - 1);
      } else {
        await load(page);
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Не удалось обновить статус'));
    }
  };

  return (
    <div className={styles.page}>
      <Header onBack={() => navigate('/admin/object')} title="Модерация" />

      <div className={styles.filterBar}>
        <select
          className={styles.filterSelect}
          value={statusFilter}
          onChange={(e) => handleFilterChange(e.target.value)}
        >
          <option value="pending">На проверке</option>
          <option value="approved">Одобренные</option>
          <option value="rejected">Отклонённые</option>
        </select>
      </div>

      <div className={styles.content}>
        {loading && <div className={styles.empty}>Загрузка...</div>}
        {error && <ErrorState title="Ошибка" description={error} onRetry={() => load(page)} />}
        {!loading && !error && items.length === 0 && (
          <div className={styles.empty}>Нет объектов в очереди</div>
        )}
        {items.map((item) => (
          <div key={item.id} className={styles.item}>
            <div className={styles.itemHeader}>
              <div className={styles.itemTitle}>{item.object?.title}</div>
              <span className={`${styles.statusBadge} ${styles[item.status]}`}>
                {item.status === 'pending' ? 'На проверке' : item.status === 'approved' ? 'Одобрено' : 'Отклонено'}
              </span>
            </div>
            <div className={styles.itemMeta}>
              {item.object?.type} • {item.object?.location} • {item.object?.price?.toLocaleString('ru-RU')} ₽
            </div>
            {item.note && <div className={styles.itemNote}>Примечание: {item.note}</div>}
            <div className={styles.itemActions}>
              <button
                className={styles.actionBtn}
                onClick={() => navigate(`/admin/objects/${item.objectId}`)}
              >
                <Eye size={16} strokeWidth={2} style={{ marginRight: 4 }} />
                Просмотр
              </button>
              {item.status === 'pending' && (
                <>
                  <button
                    className={`${styles.actionBtn} ${styles.approveBtn}`}
                    onClick={() => handleStatusUpdate(item.objectId, 'approved')}
                  >
                    <CheckCircle size={16} strokeWidth={2} style={{ marginRight: 4 }} />
                    Одобрить
                  </button>
                  <button
                    className={`${styles.actionBtn} ${styles.rejectBtn}`}
                    onClick={() => handleStatusUpdate(item.objectId, 'rejected')}
                  >
                    <XCircle size={16} strokeWidth={2} style={{ marginRight: 4 }} />
                    Отклонить
                  </button>
                </>
              )}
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
    </div>
  );
}
