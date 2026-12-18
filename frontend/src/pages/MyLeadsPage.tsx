import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import { api, getErrorMessage } from '@utils/api';
import { getLeadClientId } from '@utils/types';
import { LEAD_STATUSES } from '@utils/status';
import ErrorState from '@components/ErrorState';
import Header from '@components/Header';
import ConfirmModal from '@components/ConfirmModal';
import StatusBadge from '@components/StatusBadge';
import { Lead } from '@utils/types';
import styles from '@styles/MyLeadsPage.module.css';

const SORT_OPTIONS = [
  { value: 'createdAt_desc', label: 'Дата создания (сначала новые)' },
  { value: 'createdAt_asc', label: 'Дата создания (сначала старые)' },
  { value: 'status_asc', label: 'Статус (А-Я)' },
  { value: 'object_asc', label: 'Объект (А-Я)' },
];

export default function MyLeadsPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState('createdAt_desc');
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const navigate = useNavigate();

  const fetchLeads = async () => {
    try {
      setLoading(true);
      const clientId = getLeadClientId();
      const all: Lead[] = [];
      for (let page = 1; page <= 10000; page += 1) {
        const { data } = await api.get('/api/leads/my', {
          params: { page, limit: 50 },
          headers: { 'x-client-id': clientId },
        });
        all.push(...data);
        if (data.length < 50) break;
      }
      setLeads(all);
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Ошибка загрузки'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchLeads();
  }, []);

  const clientId = getLeadClientId();

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const leadId = deleteTarget;
    setDeleteTarget(null);
    setDeleteLoading(true);
    try {
      await api.delete(`/api/leads/my/${leadId}`, {
        headers: { 'x-client-id': clientId },
      });
      setLeads((prev) => prev.filter((l) => l.id !== leadId));
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Не удалось удалить заявку'));
    } finally {
      setDeleteLoading(false);
    }
  };

  const statusOrder = LEAD_STATUSES.map((o) => o.value);
  const statusRank = (status: string) => {
    const rank = statusOrder.indexOf(status);
    return rank === -1 ? statusOrder.length : rank;
  };

  const sortedLeads = [...leads].sort((a, b) => {
    switch (sort) {
      case 'createdAt_asc':
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      case 'status_asc': {
        const ra = statusRank(a.status);
        const rb = statusRank(b.status);
        if (ra !== rb) return ra - rb;
        return (a.status || '').localeCompare(b.status || '');
      }
      case 'object_asc':
        return (a.object?.title || '').localeCompare(b.object?.title || '');
      case 'createdAt_desc':
      default:
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    }
  });

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('ru-RU', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className={styles.page}>
      <Header onBack={() => navigate('/profile')} title="Мои заявки">
        <select
          className={styles.sortSelect}
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        >
          {SORT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </Header>

      <div className={styles.content}>
        {loading && (
          <div className={styles.skeletonList}>
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className={styles.skeletonCard}>
                <div className={`${styles.skeletonRow} ${styles.skeletonRowMedium}`} />
                <div className={styles.skeletonRow} />
                <div className={`${styles.skeletonRow} ${styles.skeletonRowShort}`} />
                <div className={styles.skeletonBtn} />
              </div>
            ))}
          </div>
        )}
        {error && <ErrorState title="Ошибка" description={error} onRetry={fetchLeads} />}
        {!loading && !error && leads.length === 0 && (
          <div className={styles.empty}>
            <p className={styles.emptyTitle}>У вас пока нет заявок</p>
            <p className={styles.emptyText}>
              Выберите интересующий объект в каталоге и оставьте заявку — мы свяжемся с вами.
            </p>
            <button
              type="button"
              className={styles.emptyBtn}
              onClick={() => navigate('/')}
            >
              Перейти в каталог
            </button>
          </div>
        )}
        <div className={styles.list}>
          {sortedLeads.map((lead) => (
            <div key={lead.id} className={styles.item}>
              <div className={styles.itemHeader}>
                <div className={styles.itemTitle}>
                  {lead.object?.title || `Объект ${lead.objectId}`}
                </div>
                <div className={styles.itemActions}>
                  <StatusBadge status={lead.status} variant="lead" />
                  <button
                    className={styles.deleteBtn}
                    onClick={() => setDeleteTarget(lead.id)}
                    aria-label="Удалить заявку"
                  >
                    <Trash2 size={18} strokeWidth={2} />
                  </button>
                </div>
              </div>
              <div className={styles.itemMeta}>
                {lead.object && (lead.object.location || lead.object.price) && (
                  <div className={styles.itemObjectMeta}>
                    {[lead.object.location, lead.object.price ? `${lead.object.price.toLocaleString('ru-RU')} ₽` : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                )}
                <div><strong>Телефон:</strong> {lead.phone}</div>
                {lead.comment && <div><strong>Комментарий:</strong> {lead.comment}</div>}
                <div><strong>Дата:</strong> {formatDate(lead.createdAt)}</div>
              </div>
              {lead.object && (
                <button className={styles.objectBtn} onClick={() => navigate(`/objects/${lead.objectId}`)}>
                  Перейти к объекту
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      <ConfirmModal
        open={!!deleteTarget}
        message="Вы действительно хотите удалить заявку? Это действие нельзя отменить."
        confirmLabel="Удалить"
        loading={deleteLoading}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
