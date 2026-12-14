import { useCallback, useEffect, useState } from 'react';
import { FileText, Search, Trash2 } from 'lucide-react';
import { adminApi, getErrorMessage } from '@utils/adminApi';
import { Lead } from '@utils/types';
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
import styles from '@styles/LeadsPage.module.css';

const PAGE_SIZE = 12;
const DEFAULT_SORT = 'createdAt_desc';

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
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const {
    page,
    q,
    status: statusFilter,
    sort,
    setParams,
  } = useListQuery({ sort: DEFAULT_SORT });
  const setSearchParam = useCallback(
    (value: string) => setParams({ q: value || null, page: null }),
    [setParams]
  );
  const search = useDebouncedSearchParam(q, setSearchParam);

  const [total, setTotal] = useState(0);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const fetchLeads = useCallback(
    async (targetPage: number) => {
      try {
        setLoading(true);
        setError(null);
        const { data, headers } = await adminApi.get('/api/leads', {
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
        setLeads(data);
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
    void fetchLeads(page);
  }, [fetchLeads, page]);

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

  const handleStatusChange = async (leadId: string, status: string) => {
    try {
      await adminApi.patch(`/api/leads/${leadId}/status`, { status });
      setToast({ type: 'success', message: 'Статус заявки обновлён' });
      setLeads((prev) => prev.map((lead) => (lead.id === leadId ? { ...lead, status } : lead)));
      if (statusFilter && status !== statusFilter) {
        await fetchLeads(page);
      }
    } catch (err: unknown) {
      setToast({
        type: 'error',
        message: getErrorMessage(err, 'Не удалось сменить статус'),
      });
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const leadId = deleteTarget;
    setDeleteTarget(null);
    setDeleteLoading(true);
    try {
      await adminApi.delete(`/api/leads/${leadId}`);
      setToast({ type: 'success', message: 'Заявка удалена' });
      if (leads.length <= 1 && page > 1) {
        setParams({ page: page - 1 });
      } else {
        await fetchLeads(page);
      }
    } catch (err: unknown) {
      setToast({
        type: 'error',
        message: getErrorMessage(err, 'Не удалось удалить заявку'),
      });
    } finally {
      setDeleteLoading(false);
    }
  };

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

  const hasFilters = Boolean(q || statusFilter || sort !== DEFAULT_SORT);

  return (
    <div className={styles.page}>
      <Header title="Заявки" />

      <Toast toast={toast} onClose={() => setToast(null)} />

      <div className={styles.content}>
        <div className={styles.toolbar}>
          <SearchInput
            value={search.value}
            onChange={search.onChange}
            onClear={search.clear}
            placeholder="Имя, телефон или объект"
            ariaLabel="Поиск заявок"
          />
          <StatusFilter
            variant="lead"
            value={statusFilter}
            onChange={handleStatusFilterChange}
          />
          <select
            className={styles.sortSelect}
            value={sort}
            onChange={(e) => handleSortChange(e.target.value)}
            aria-label="Сортировка заявок"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>

        {loading && <ListSkeleton count={4} />}
        {error && (
          <ErrorState
            title="Не удалось загрузить заявки"
            description={error}
            onRetry={() => fetchLeads(page)}
          />
        )}
        {!loading && !error && leads.length === 0 && (
          hasFilters ? (
            <EmptyState
              title="Ничего не найдено"
              description="Измените поисковый запрос или сбросьте фильтры."
              icon={<Search size={28} strokeWidth={1.6} />}
              action={<button type="button" onClick={resetFilters}>Сбросить фильтры</button>}
            />
          ) : (
            <EmptyState
              title="Пока нет заявок"
              description="Заявки появятся здесь, как только клиенты отправят их из каталога."
              icon={<FileText size={28} strokeWidth={1.6} />}
            />
          )
        )}

        <div className={styles.list}>
          {!loading && !error && leads.map((lead) => (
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
                    onClick={() => setDeleteTarget(lead.id)}
                    aria-label="Удалить заявку"
                  >
                    <Trash2 size={18} strokeWidth={2} />
                  </button>
                </div>
              </div>
              <div className={styles.itemMeta}>
                <div><strong>Тип:</strong> {lead.purpose === 'presentation' ? 'Запрос презентации' : 'Заявка'}</div>
                <div><strong>Клиент:</strong> {lead.name}</div>
                <div><strong>Телефон:</strong> {lead.phone}</div>
                {lead.comment && <div><strong>Комментарий:</strong> {lead.comment}</div>}
                <div><strong>Дата:</strong> {formatDate(lead.createdAt)}</div>
              </div>
            </div>
          ))}
        </div>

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
        message="Вы действительно хотите удалить заявку? Это действие нельзя отменить."
        confirmLabel="Удалить"
        loading={deleteLoading}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
