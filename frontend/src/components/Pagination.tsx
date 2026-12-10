import { ChevronLeft, ChevronRight } from 'lucide-react';
import { buildPageItems } from '@utils/pagination';
import styles from '@styles/Pagination.module.css';

type PaginationProps = {
  page: number;
  totalPages: number;
  total?: number;
  disabled?: boolean;
  onChange: (page: number) => void;
  className?: string;
};

export default function Pagination({
  page,
  totalPages,
  total,
  disabled = false,
  onChange,
  className,
}: PaginationProps) {
  if (totalPages <= 1) return null;

  const items = buildPageItems(page, totalPages);

  return (
    <nav
      className={[styles.pagination, className].filter(Boolean).join(' ')}
      aria-label="Пагинация"
    >
      <button
        type="button"
        className={styles.navBtn}
        onClick={() => onChange(page - 1)}
        disabled={disabled || page <= 1}
        aria-label="Предыдущая страница"
      >
        <ChevronLeft size={18} strokeWidth={2} />
      </button>

      {items.map((item, index) =>
        item === 'ellipsis' ? (
          <span key={`ellipsis-${index}`} className={styles.ellipsis}>
            …
          </span>
        ) : (
          <button
            key={item}
            type="button"
            className={item === page ? `${styles.pageBtn} ${styles.active}` : styles.pageBtn}
            onClick={() => onChange(item)}
            disabled={disabled}
            aria-current={item === page ? 'page' : undefined}
            aria-label={`Страница ${item}`}
          >
            {item}
          </button>
        )
      )}

      <button
        type="button"
        className={styles.navBtn}
        onClick={() => onChange(page + 1)}
        disabled={disabled || page >= totalPages}
        aria-label="Следующая страница"
      >
        <ChevronRight size={18} strokeWidth={2} />
      </button>

      {typeof total === 'number' && (
        <span className={styles.total}>Всего: {total}</span>
      )}
    </nav>
  );
}
