import { X } from 'lucide-react';
import { CITIES, OBJECT_TYPES } from '../data/cities';
import { DEAL_TYPE_FILTER_OPTIONS } from '@utils/types';
import type { DealTypeFilter } from '@utils/types';

type SortOption = 'createdAt' | 'price' | 'area' | 'landArea' | 'leaseEndYear';

export type Filters = {
  types: string[];
  dealType: DealTypeFilter;
  minPrice: string;
  maxPrice: string;
  minArea: string;
  maxArea: string;
  minLandArea: string;
  maxLandArea: string;
  city: string;
  sortBy: SortOption;
  sortOrder: 'asc' | 'desc';
  leaseEndYearBefore: string;
  leaseEndYearAfter: string;
};

type CatalogFiltersProps = {
  styles: Record<string, string>;
  filters: Filters;
  setFilters: (filters: Filters) => void;
  showFilters: boolean;
  setShowFilters: (value: boolean) => void;
  resetFilters: () => void;
  applyFilters?: () => void;
};

export default function CatalogFilters({
  styles = {},
  filters,
  setFilters,
  showFilters,
  setShowFilters,
  resetFilters,
  applyFilters,
}: CatalogFiltersProps) {
  const toggleType = (type: string) => {
    const next = filters.types.includes(type)
      ? filters.types.filter((t) => t !== type)
      : [...filters.types, type];
    setFilters({ ...filters, types: next });
  };

  return (
    <div className={`${styles.filterOverlay} ${showFilters ? styles.open : ''}`}>
      <div className={styles.filterModal}>
        <div className={styles.filterHeader}>
          <h2>Фильтры</h2>
          <button
            className={styles.closeBtn}
            onClick={() => setShowFilters(false)}
            aria-label="Закрыть фильтры"
          >
            <X size={20} strokeWidth={2} />
          </button>
        </div>

        <div className={styles.filterBody}>
          <div className={styles.filterSection}>
            <h3 className={styles.filterSectionTitle}>Тип сделки</h3>
            <div className={styles.checkboxGroup}>
              {DEAL_TYPE_FILTER_OPTIONS.map((option) => (
                <label key={option.value || 'all'} className={styles.checkbox}>
                  <input
                    type="radio"
                    name="dealType"
                    checked={filters.dealType === option.value}
                    onChange={() => setFilters({ ...filters, dealType: option.value })}
                  />
                  <span className={styles.checkboxLabel}>{option.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className={styles.filterSection}>
            <h3 className={styles.filterSectionTitle}>Вид объекта</h3>
            {filters.types.length > 0 && (
              <div className={styles.activeChips}>
                {filters.types.map((t) => (
                  <span key={t} className={styles.activeChip} onClick={() => toggleType(t)}>
                    {t} <X size={12} />
                  </span>
                ))}
              </div>
            )}
            <div className={styles.checkboxGroup}>
              {OBJECT_TYPES.map((type) => (
                <label key={type} className={styles.checkbox}>
                  <input
                    type="checkbox"
                    checked={filters.types.includes(type)}
                    onChange={() => toggleType(type)}
                  />
                  <span className={styles.checkboxLabel}>{type}</span>
                </label>
              ))}
            </div>
          </div>

          <div className={styles.filterSection}>
            <h3 className={styles.filterSectionTitle}>Цена, ₽</h3>
            <div className={styles.filterRow}>
              <input
                className={styles.filterInput}
                placeholder="От"
                type="number"
                value={filters.minPrice}
                onChange={(e) =>
                  setFilters({ ...filters, minPrice: e.target.value })
                }
              />
              <input
                className={styles.filterInput}
                placeholder="До"
                type="number"
                value={filters.maxPrice}
                onChange={(e) =>
                  setFilters({ ...filters, maxPrice: e.target.value })
                }
              />
            </div>
          </div>

          <div className={styles.filterSection}>
            <h3 className={styles.filterSectionTitle}>Площадь помещения, м²</h3>
            <div className={styles.filterRow}>
              <input
                className={styles.filterInput}
                placeholder="От"
                type="number"
                step="0.1"
                value={filters.minArea}
                onChange={(e) =>
                  setFilters({ ...filters, minArea: e.target.value })
                }
              />
              <input
                className={styles.filterInput}
                placeholder="До"
                type="number"
                step="0.1"
                value={filters.maxArea}
                onChange={(e) =>
                  setFilters({ ...filters, maxArea: e.target.value })
                }
              />
            </div>
          </div>

          <div className={styles.filterSection}>
            <h3 className={styles.filterSectionTitle}>Площадь ЗУ, м²</h3>
            <div className={styles.filterRow}>
              <input
                className={styles.filterInput}
                placeholder="От"
                type="number"
                step="0.1"
                value={filters.minLandArea}
                onChange={(e) =>
                  setFilters({ ...filters, minLandArea: e.target.value })
                }
              />
              <input
                className={styles.filterInput}
                placeholder="До"
                type="number"
                step="0.1"
                value={filters.maxLandArea}
                onChange={(e) =>
                  setFilters({ ...filters, maxLandArea: e.target.value })
                }
              />
            </div>
          </div>

          <div className={styles.filterSection}>
            <h3 className={styles.filterSectionTitle}>Окончание договора (год)</h3>
            <div className={styles.filterRow}>
              <input
                className={styles.filterInput}
                placeholder="От года"
                type="number"
                min="1900"
                max="2100"
                value={filters.leaseEndYearAfter}
                onChange={(e) =>
                  setFilters({ ...filters, leaseEndYearAfter: e.target.value })
                }
              />
              <input
                className={styles.filterInput}
                placeholder="До года"
                type="number"
                min="1900"
                max="2100"
                value={filters.leaseEndYearBefore}
                onChange={(e) =>
                  setFilters({ ...filters, leaseEndYearBefore: e.target.value })
                }
              />
            </div>
          </div>

          <div className={styles.filterSection}>
            <h3 className={styles.filterSectionTitle}>Город</h3>
            <select
              className={styles.filterSelect}
              value={filters.city}
              onChange={(e) =>
                setFilters({ ...filters, city: e.target.value })
              }
            >
              <option value="">Выберите город</option>
              {CITIES.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className={styles.filterFooter}>
          <button className={styles.resetFilterBtn} onClick={resetFilters}>
            Сбросить
          </button>
          <button
            className={styles.applyFilterBtn}
            onClick={() => {
              if (applyFilters) applyFilters();
              else setShowFilters(false);
            }}
          >
            Применить
          </button>
        </div>
      </div>
    </div>
  );
}
