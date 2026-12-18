import { useState } from 'react';
import { BuildingComplex } from 'lucide-react';
import { useObjects } from '@utils/useObjects';
import { DEAL_TYPE_FILTER_OPTIONS } from '@utils/types';
import CatalogHeader from '@components/CatalogHeader';
import CatalogFilters, { type Filters } from '@components/CatalogFilters';
import ErrorState from '@components/ErrorState';
import ObjectCard, { ObjectCardSkeleton } from '@components/ObjectCard';
import styles from '@styles/CatalogPage.module.css';

type SortOption = 'createdAt' | 'price' | 'area' | 'landArea' | 'leaseEndYear';

export default function CatalogPage() {
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState<Filters>({
    types: [],
    dealType: '',
    minPrice: '',
    maxPrice: '',
    minArea: '',
    maxArea: '',
    minLandArea: '',
    maxLandArea: '',
    city: '',
    sortBy: 'createdAt' as SortOption,
    sortOrder: 'desc' as 'asc' | 'desc',
    leaseEndYearBefore: '',
    leaseEndYearAfter: '',
  });
  const { objects, loading, error, refetch } = useObjects(filters);

  const resetFilters = () => {
    setFilters({
      types: [], dealType: '', minPrice: '', maxPrice: '', minArea: '', maxArea: '',
      minLandArea: '', maxLandArea: '', city: '',
      sortBy: 'createdAt' as SortOption, sortOrder: 'desc' as 'asc' | 'desc',
      leaseEndYearBefore: '', leaseEndYearAfter: '',
    });
  };

  return (
    <main className={styles.page}>
      <CatalogHeader
        styles={styles}
        refetch={refetch}
        setShowFilters={setShowFilters}
        loading={loading}
      />

      <div className={styles.filterChips} role="group" aria-label="Тип сделки">
        {DEAL_TYPE_FILTER_OPTIONS.map((option) => (
          <button
            key={option.value || 'all'}
            type="button"
            className={`${styles.chip} ${filters.dealType === option.value ? styles.chipActive : ''}`}
            aria-pressed={filters.dealType === option.value}
            onClick={() => setFilters((prev) => ({ ...prev, dealType: option.value }))}
          >
            {option.label}
          </button>
        ))}
      </div>

      <CatalogFilters
        styles={styles}
        filters={filters}
        setFilters={setFilters}
        showFilters={showFilters}
        setShowFilters={setShowFilters}
        resetFilters={resetFilters}
      />

      {loading ? (
        <div className={styles.list}>
          <ObjectCardSkeleton count={6} />
        </div>
      ) : error ? (
        <ErrorState title="Не удалось загрузить объекты" description={error} onRetry={refetch} />
      ) : objects.length === 0 ? (
        <div className={styles.list}>
          <div className={styles.empty}>
            <div className={styles.emptyIcon}>
              <BuildingComplex size={64} strokeWidth={1} color="#ccc" />
            </div>
            <p className={styles.emptyText}>Объекты не найдены</p>
            <button className={styles.emptyBtn} onClick={resetFilters}>
              Сбросить фильтры
            </button>
          </div>
        </div>
      ) : (
        <div className={styles.list}>
          {objects.map((obj, idx) => (
            <ObjectCard key={obj.id} object={obj} priority={idx === 0} />
          ))}
        </div>
      )}
    </main>
  );
}
