import { useNavigate } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { useFavorites } from '@context/FavoritesContext';
import { useObjects } from '@utils/useObjects';
import ErrorState from '@components/ErrorState';
import ObjectCard, { ObjectCardSkeleton } from '@components/ObjectCard';
import { ObjectType } from '@utils/types';
import Header from '@components/Header';
import styles from '@styles/FavoritesPage.module.css';

export default function FavoritesPage() {
  const navigate = useNavigate();
  const { favoriteIds } = useFavorites();
  const { objects, loading, error, refetch } = useObjects();
  const favorites = objects.filter((obj): obj is ObjectType => favoriteIds.has(obj.id));

  if (loading) {
    return (
      <div className={styles.page}>
        <Header title="Избранное" />
        <div className={styles.list}>
          <ObjectCardSkeleton count={6} />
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
            {favorites.map((obj, idx) => (
              <ObjectCard key={obj.id} object={obj} priority={idx === 0} />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
