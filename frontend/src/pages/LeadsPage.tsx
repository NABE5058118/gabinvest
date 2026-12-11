import { useState, useEffect } from 'react';
import { Trash2 } from 'lucide-react';
import { adminApi, getErrorMessage } from '@utils/adminApi';
import { Lead } from '@utils/types';
import { LEAD_STATUSES } from '@utils/status';
import ErrorState from '@components/ErrorState';
import Header from '@components/Header';
import StatusBadge from '@components/StatusBadge';
import Pagination from '@components/Pagination';
import styles from '@styles/LeadsPage.module.css';

const PAGE_SIZE = 12;

const SORT_OPTIONS = [
  { value: 'createdAt_desc', label: 'Дата создания (сначала новые)' },
  { value: 'createdAt_asc', label: 'Дата создания (сначала старые)' },
  { value: 'name_asc', label: 'Имя клиента (А-Я)' },
  { value: 'name_desc', label: 'Имя клиента (Я-А)' },
  { value: 'status_asc', label: 'Статус (новые → отменённые)' },
  { value: 'object_asc', label: 'Объект (А-Я)' },
];

export default function LeadsPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState('createdAt_desc');
  const [page, setPage] = useState(1);

  const fetchLeads = async () => {
    try {
      setLoading(true);
      const all: Lead[] = [];
      for (let page = 1; page <= 10000; page += 1) {
        const { data } = await adminApi.get('/api/leads', { params: { page, limit: 50 } });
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

  const handleStatusChange = async (leadId: string, status: string) => {
    try {
      await adminApi.patch(`/api/leads/${leadId}/status`, { status });
      setLeads(leads.map((l) => (l.id === leadId ? { ...l, status } : l)));
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Не удалось сменить статус'));
    }
  };

  const handleDelete = async (leadId: string) => {
    if (!confirm('Удалить заявку?')) return;
    try {
      await adminApi.delete(`/api/leads/${leadId}`);
      setLeads(leads.filter((l) => l.id !== leadId));
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Не удалось удалить заявку'));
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
      case 'name_asc':
        return (a.name || '').localeCompare(b.name || '');
      case 'name_desc':
        return (b.name || '').localeCompare(a.name || '');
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

  const totalPages = Math.max(1, Math.ceil(sortedLeads.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedLeads = sortedLeads.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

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
      <Header title="Заявки">
        <select
          className={styles.sortSelect}
          value={sort}
          onChange={(e) => {
            setSort(e.target.value);
            setPage(1);
          }}
        >
          {SORT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </Header>

      <div className={styles.content}>
        {loading && <div className={styles.empty}>Загрузка...</div>}
        {error && <ErrorState title="Ошибка" description={error} onRetry={fetchLeads} />}
        {!loading && !error && leads.length === 0 && (
          <div className={styles.empty}>Нет заявок</div>
        )}
        <div className={styles.list}>
          {pagedLeads.map((lead) => (
            <div key={lead.id} className={styles.item}>
              <div className={styles.itemHeader}>
                <div className={styles.itemTitle}>
                  {lead.object?.title || `Объект ${lead.objectId}`}
                </div>
                <div className={styles.itemActions}>
                  <StatusBadge
                    status={lead.status}
                    variant="lead"
                    onChange={(status) => handleStatusChange(lead.id, status)}
                  />
                  <button
                    className={styles.deleteBtn}
                    onClick={() => handleDelete(lead.id)}
                    aria-label="Удалить заявку"
                  >
                    <Trash2 size={18} strokeWidth={2} />
                  </button>
                </div>
              </div>
              <div className={styles.itemMeta}>
                <div><strong>Тип:</strong> {lead.purpose === 'presentation' ? 'Запрос презентации' : 'Консультация'}</div>
                <div><strong>Клиент:</strong> {lead.name}</div>
                <div><strong>Телефон:</strong> {lead.phone}</div>
                {lead.comment && <div><strong>Комментарий:</strong> {lead.comment}</div>}
                <div><strong>Дата:</strong> {formatDate(lead.createdAt)}</div>
              </div>
            </div>
          ))}
        </div>

        <Pagination
          page={currentPage}
          totalPages={totalPages}
          total={sortedLeads.length}
          onChange={setPage}
        />
      </div>
    </div>
  );
}
