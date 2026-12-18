import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Heart, MapPin, BuildingComplex, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { useFavorites } from '@context/FavoritesContext';
import { useObjects } from '@utils/useObjects';
import { DEAL_TYPE_FILTER_OPTIONS } from '@utils/types';
import CatalogHeader from '@components/CatalogHeader';
import CatalogFilters, { type Filters } from '@components/CatalogFilters';
import ErrorState from '@components/ErrorState';
import styles from '@styles/CatalogPage.module.css';

type SortOption = 'createdAt' | 'price' | 'area' | 'landArea' | 'leaseEndYear';

export default function CatalogPage() {
  const navigate = useNavigate();
  const { favoriteIds, toggleFavorite } = useFavorites();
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

  const typeLabels: Record<string, string> = {
    'ГАБ': 'ГАБ',
    'Торговый центр': 'Торговый центр',
    'Земельный участок': 'Земельный участок',
    'Офис': 'Офис',
    'Склад': 'Склад',
    'Гостиница': 'Гостиница',
    'Помещение свободного назначения': 'Помещение свободного назначения',
    'Готовый бизнес': 'Готовый бизнес',
    'Производство': 'Производство',
  };

  const priceIndicatorLabels: Record<string, { label: string; icon: typeof TrendingUp }> = {
    'above_market': { label: 'Выше рынка', icon: TrendingUp },
    'market': { label: 'По рынку', icon: Minus },
    'below_market': { label: 'Ниже рынка', icon: TrendingDown },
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
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className={styles.skeletonCard}>
              <div className={styles.skeletonImage} />
              <div className={styles.skeletonBody}>
                <div className={`${styles.skeletonLine} ${styles.skeletonLineShort}`} />
                <div className={styles.skeletonLine} />
                <div className={`${styles.skeletonLine} ${styles.skeletonLineShort}`} />
              </div>
            </div>
          ))}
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
            <div
              key={obj.id}
              className={`${styles.card} ${obj.isHot ? styles.cardHot : ''}`}
              onClick={() => navigate(`/objects/${obj.id}`)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  if ((e.target as HTMLElement).closest('button')) return;
                  e.preventDefault();
                  navigate(`/objects/${obj.id}`);
                }
              }}
              tabIndex={0}
              role="link"
            >
              <div className={styles.cardImage}>
                {obj.isHot && <div className={styles.hotBadge} aria-label="Горячий объект">Горячий объект</div>}
                {obj.images && obj.images.length > 0 ? (
                  <img
                    src={obj.images[0].url}
                    alt={obj.title}
                    className={styles.cardImg}
                    width={300}
                    height={200}
                    {...(idx === 0 ? { fetchpriority: 'high' } : { loading: 'lazy' })}
                    decoding="async"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = 'none';
                    }}
                  />
                ) : obj.image ? (
                  <img
                    src={obj.image}
                    alt={obj.title}
                    className={styles.cardImg}
                    width={300}
                    height={200}
                    {...(idx === 0 ? { fetchpriority: 'high' } : { loading: 'lazy' })}
                    decoding="async"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = 'none';
                    }}
                  />
                ) : (
                  <div className={styles.placeholder}>
                    <BuildingComplex size={64} strokeWidth={1} color="#ccc" />
                  </div>
                )}
                <span className={styles.typeBadge}>{typeLabels[obj.type] || obj.type}</span>
                {obj.priceIndicator && priceIndicatorLabels[obj.priceIndicator] && (
                  <span className={`${styles.priceIndicatorBadge} ${styles[obj.priceIndicator]}`}>
                    {(() => {
                      const Icon = priceIndicatorLabels[obj.priceIndicator].icon;
                      return <Icon size={12} strokeWidth={2} />;
                    })()}
                    {priceIndicatorLabels[obj.priceIndicator].label}
                  </span>
                )}
                <button
                  key={obj.id}
                  type="button"
                  className={styles.favoriteBtn}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleFavorite(obj.id);
                  }}
                  aria-label={favoriteIds.has(obj.id) ? 'Убрать из избранного' : 'Добавить в избранное'}
                >
                  <Heart
                    size={20}
                    strokeWidth={2}
                    fill={favoriteIds.has(obj.id) ? '#ff0000' : 'none'}
                  />
                </button>
              </div>
              <div className={styles.cardBody}>
                <h3 className={styles.cardTitle}>{obj.title}</h3>
                <p className={styles.cardLocation}>
                  <MapPin size={12} strokeWidth={2} />
                  {obj.location}
                </p>
                <div className={styles.cardFooter}>
                  {obj.priceLabel ? (
                    <span className={styles.price}>{obj.priceLabel}</span>
                  ) : obj.dealType === 'rent' ? (
                    obj.pricePerSqmMin !== undefined && obj.pricePerSqmMin !== null && obj.pricePerSqm !== undefined && obj.pricePerSqm !== null ? (
                      <span className={styles.price}>от {obj.pricePerSqmMin.toLocaleString('ru-RU')} ₽/м²</span>
                    ) : obj.pricePerSqm !== undefined && obj.pricePerSqm !== null ? (
                      <span className={styles.price}>{obj.pricePerSqm.toLocaleString('ru-RU')} ₽/м²</span>
                    ) : (
                      <span className={styles.price}>Цена по запросу</span>
                    )
                  ) : obj.price !== undefined && obj.price !== null ? (
                    <span className={styles.price}>{obj.price.toLocaleString('ru-RU')} ₽</span>
                  ) : (
                    <span className={styles.price}>Цена по запросу</span>
                  )}
                  {obj.paybackYears && <span className={styles.payback}>Окупаемость: {obj.paybackYears} лет</span>}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
