import { useNavigate } from 'react-router-dom';
import { Heart, MapPin, BuildingComplex, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { useFavorites } from '@context/FavoritesContext';
import { ObjectType } from '@utils/types';
import {
  getDealTypeLabel,
  getObjectDiscountPercent,
  getObjectOldPriceLabel,
  getObjectPriceLabel,
  getObjectPricePerSqmLabel,
} from '@utils/objectPrice';
import styles from '@styles/ObjectCard.module.css';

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
  above_market: { label: 'Выше рынка', icon: TrendingUp },
  market: { label: 'По рынку', icon: Minus },
  below_market: { label: 'Ниже рынка', icon: TrendingDown },
};

function formatLocation(city?: string | null, location?: string | null): string {
  const cleanCity = city?.trim() || '';
  const cleanLocation = location?.trim() || '';
  if (!cleanCity) return cleanLocation;
  if (!cleanLocation) return cleanCity;
  if (cleanLocation.toLowerCase().startsWith(cleanCity.toLowerCase())) return cleanLocation;
  return `${cleanCity}, ${cleanLocation}`;
}

type ObjectCardProps = {
  object: ObjectType;
  priority?: boolean;
};

export default function ObjectCard({ object: obj, priority = false }: ObjectCardProps) {
  const navigate = useNavigate();
  const { favoriteIds, toggleFavorite } = useFavorites();

  const images = obj.images && obj.images.length > 0
    ? obj.images
    : obj.image
      ? [{ id: 'legacy', url: obj.image, sort: 0 }]
      : [];
  const mainImage = images[0]?.url;
  const locationText = formatLocation(obj.city, obj.location);
  const currentPrice = getObjectPriceLabel(obj);
  const oldPrice = getObjectOldPriceLabel(obj);
  const showOldPrice = Boolean(oldPrice && oldPrice !== currentPrice);
  const discountPercent = showOldPrice ? getObjectDiscountPercent(obj) : null;
  const pricePerSqm = getObjectPricePerSqmLabel(obj);
  const indicator = obj.priceIndicator && priceIndicatorLabels[obj.priceIndicator]
    ? priceIndicatorLabels[obj.priceIndicator]
    : null;
  const isFavorite = favoriteIds.has(obj.id);
  const typeLabel = typeLabels[obj.type] || obj.type;

  return (
    <div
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
        {obj.isHot && (
          <div className={styles.hotBadge} aria-label="Горячий объект">Горячий объект</div>
        )}
        {mainImage ? (
          <img
            src={mainImage}
            alt={obj.title}
            className={styles.cardImg}
            width={300}
            height={200}
            {...(priority ? { fetchpriority: 'high' } : { loading: 'lazy' })}
            decoding="async"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = 'none';
            }}
          />
        ) : (
          <div className={styles.placeholder}>
            <BuildingComplex size={56} strokeWidth={1} color="#b9c0cc" />
          </div>
        )}
        {images.length > 1 && (
          <span className={styles.photoCount}>1 / {images.length}</span>
        )}
        <button
          key={obj.id}
          type="button"
          className={`${styles.favoriteBtn} ${isFavorite ? styles.favoriteBtnActive : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            toggleFavorite(obj.id);
          }}
          aria-label={isFavorite ? 'Убрать из избранного' : 'Добавить в избранное'}
          aria-pressed={isFavorite}
        >
          <Heart
            size={20}
            strokeWidth={2}
            fill={isFavorite ? '#ff0000' : 'none'}
          />
        </button>
      </div>
      <div className={styles.cardBody}>
        <div className={styles.cardMeta}>
          <span className={styles.dealType}>{getDealTypeLabel(obj.dealType)}</span>
          <span className={styles.metaDivider} aria-hidden="true">·</span>
          <span className={styles.cardType}>{typeLabel}</span>
        </div>
        <h3 className={styles.cardTitle}>{obj.title}</h3>
        {locationText && (
          <p className={styles.cardLocation}>
            <MapPin size={13} strokeWidth={2} />
            <span>{locationText}</span>
          </p>
        )}
        {((obj.area !== undefined && obj.area !== null) || pricePerSqm || obj.paybackYears) && (
          <div className={styles.specs}>
            {obj.area !== undefined && obj.area !== null && (
              <span className={styles.specChip}>{obj.area.toLocaleString('ru-RU')} м²</span>
            )}
            {pricePerSqm && (
              <span className={styles.specChip}>{pricePerSqm}</span>
            )}
            {obj.paybackYears && (
              <span className={styles.specChip}>Окупаемость {obj.paybackYears} лет</span>
            )}
          </div>
        )}
        <div className={styles.priceRow}>
          <span className={styles.priceGroup}>
            {showOldPrice && (
              <span className={styles.oldPrice} aria-label={`Старая цена: ${oldPrice}`}>
                {oldPrice}
              </span>
            )}
            <span className={styles.price}>{currentPrice}</span>
          </span>
          {(indicator || discountPercent !== null) && (
            <span className={styles.priceMeta}>
              {discountPercent !== null && (
                <span className={styles.discountBadge}>−{discountPercent}%</span>
              )}
              {indicator && obj.priceIndicator && (
                <span className={`${styles.priceIndicator} ${styles[obj.priceIndicator]}`}>
                  {(() => {
                    const Icon = indicator.icon;
                    return <Icon size={12} strokeWidth={2} />;
                  })()}
                  {indicator.label}
                </span>
              )}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

type ObjectCardSkeletonProps = {
  count?: number;
};

export function ObjectCardSkeleton({ count = 6 }: ObjectCardSkeletonProps) {
  return (
    <>
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className={styles.skeletonCard}>
          <div className={styles.skeletonImage} />
          <div className={styles.skeletonBody}>
            <div className={`${styles.skeletonLine} ${styles.skeletonLineShort}`} />
            <div className={styles.skeletonLine} />
            <div className={`${styles.skeletonLine} ${styles.skeletonLineShort}`} />
            <div className={styles.skeletonChips}>
              <div className={styles.skeletonChip} />
              <div className={styles.skeletonChip} />
            </div>
            <div className={styles.skeletonPrice} />
          </div>
        </div>
      ))}
    </>
  );
}
