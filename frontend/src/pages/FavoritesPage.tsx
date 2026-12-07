import { useNavigate } from 'react-router-dom';
import { Heart, MapPin, LayoutGrid } from 'lucide-react';
import { useFavorites } from '@context/FavoritesContext';
import { useObjects } from '@utils/useObjects';
import ErrorState from '@components/ErrorState';
import { ObjectType } from '@utils/types';
import Header from '@components/Header';
import styles from '@styles/FavoritesPage.module.css';

const typeLabels: Record<string, string> = {
  'ГАБ': 'ГАБ',
  'Торговый центр': 'Торговый центр',
  'Земельный участок': 'Земельный участок',
  'Офис': 'Офис',
  'Склад': 'Склад',
  'Гостиница': 'Гостиница',
  'Помещение свободного назначения': 'Помещение свободного назначения',
};

const priceIndicatorLabels: Record<string, { label: string }> = {
  'above_market': { label: 'Выше рынка' },
  'market': { label: 'По рынку' },
  'below_market': { label: 'Ниже рынка' },
};

export default function FavoritesPage() {
  const navigate = useNavigate();
  const { favoriteIds, toggleFavorite } = useFavorites();
  const { objects, loading, error, refetch } = useObjects();
  const favorites = objects.filter((obj): obj is ObjectType => favoriteIds.has(obj.id));

  if (loading) {
    return (
      <div className={styles.page}>
        <Header title="Избранное" />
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
      </div>
    );
  }

  if (error) {
    return (
      <div className={styles.page}>
        <Header title="Избранное" />
        <ErrorState title="Не удалось загрузить избранное" description={error} onRetry={refetch} />
      </div>
    );
  }

  return (
    <main className={styles.page}>
      <Header title="Избранное" />

      <div className={styles.content}>
        {favorites.length === 0 ? (
          <div className={styles.empty}>
            <div className={styles.emptyIcon}>
              <Heart size={80} strokeWidth={1.5} color="#ccc" />
            </div>
            <p className={styles.emptyText}>В избранном пока пусто</p>
            <p className={styles.emptyHint}>Добавьте понравившиеся объекты, чтобы вернуться к ним позже</p>
            <button className={styles.emptyBtn} onClick={() => navigate('/')}>
              Перейти в каталог
            </button>
          </div>
        ) : (
          <div className={styles.list}>
            {favorites.map((obj) => (
              <div
                key={obj.id}
                className={styles.card}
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
                  {obj.images && obj.images.length > 0 ? (
                    <img
                      src={obj.images[0].url}
                      alt={obj.title}
                      className={styles.cardImg}
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  ) : obj.image ? (
                    <img
                      src={obj.image}
                      alt={obj.title}
                      className={styles.cardImg}
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  ) : (
                    <div className={styles.placeholder}>
                      <LayoutGrid size={48} strokeWidth={1} color="#ccc" />
                    </div>
                  )}
                  <span className={styles.typeBadge}>{typeLabels[obj.type] || obj.type}</span>
                  {obj.priceIndicator && priceIndicatorLabels[obj.priceIndicator] && (
                    <span className={`${styles.priceIndicatorBadge} ${styles[obj.priceIndicator]}`}>
                      {priceIndicatorLabels[obj.priceIndicator].label}
                    </span>
                  )}
                  <button
                    type="button"
                    className={styles.favoriteBtn}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFavorite(obj.id);
                    }}
                    aria-label={favoriteIds.has(obj.id) ? 'Убрать из избранного' : 'Добавить в избранное'}
                  >
                    <Heart size={20} strokeWidth={2} fill={favoriteIds.has(obj.id) ? '#ff0000' : 'none'} />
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
                    {obj.paybackYears && <span className={styles.yield}>Окупаемость: {obj.paybackYears} лет</span>}
                  </div>
                  {obj.anchorTenantName && (
                    <div className={styles.anchorTenant}>
                      Якорный арендатор: {obj.anchorTenantName}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
