import { useNavigate } from 'react-router-dom';
import { ArrowRight, ImageMinus, MapPin } from 'lucide-react';
import { useCases } from '@utils/useCases';
import ErrorState from '@components/ErrorState';
import Header from '@components/Header';
import styles from '@styles/CasesPage.module.css';

function formatCasesCount(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} кейс`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} кейса`;
  return `${count} кейсов`;
}

export default function CasesPage() {
  const navigate = useNavigate();
  const { cases, loading, error, refetch } = useCases();

  if (loading) {
    return (
      <main className={styles.page}>
        <Header title="Кейсы" />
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
      </main>
    );
  }

  if (error) {
    return (
      <main className={styles.page}>
        <Header title="Кейсы" />
        <ErrorState title="Не удалось загрузить кейсы" description={error} onRetry={refetch} />
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <Header title="Кейсы" />

      <div className={styles.intro}>
        <p className={styles.introText}>
          Реализованные проекты: как объекты выглядели до и после изменений.
        </p>
        {cases.length > 0 && (
          <span className={styles.introCount}>{formatCasesCount(cases.length)}</span>
        )}
      </div>

      <div className={styles.list}>
        {cases.length === 0 ? (
          <div className={styles.empty}>
            <div className={styles.emptyIcon}>
              <ImageMinus size={64} strokeWidth={1} color="#ccc" />
            </div>
            <p className={styles.emptyText}>Кейсы не найдены</p>
          </div>
        ) : (
          cases.map((c, idx) => {
            const hasBefore = Boolean(c.imageBefore);
            const hasAfter = Boolean(c.imageAfter);
            const hasPair = hasBefore && hasAfter;
            const singleImage = hasBefore ? c.imageBefore : hasAfter ? c.imageAfter : c.images?.[0]?.url;

            return (
              <div
                key={c.id}
                className={styles.card}
                onClick={() => navigate(`/cases/${c.id}`)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    if ((e.target as HTMLElement).closest('button')) return;
                    e.preventDefault();
                    navigate(`/cases/${c.id}`);
                  }
                }}
                tabIndex={0}
                role="link"
              >
                <div className={styles.cardImage}>
                  {hasPair ? (
                    <div className={styles.beforeAfter}>
                      <div className={styles.pair}>
                        <img
                          src={c.imageBefore || ''}
                          alt={`До: ${c.title}`}
                          className={styles.pairImg}
                          loading={idx === 0 ? 'eager' : 'lazy'}
                          decoding="async"
                          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                        />
                        <span className={styles.pairLabel}>До</span>
                      </div>
                      <div className={styles.pair}>
                        <img
                          src={c.imageAfter || ''}
                          alt={`После: ${c.title}`}
                          className={styles.pairImg}
                          loading={idx === 0 ? 'eager' : 'lazy'}
                          decoding="async"
                          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                        />
                        <span className={styles.pairLabel}>После</span>
                      </div>
                    </div>
                  ) : singleImage ? (
                    <img
                      src={singleImage}
                      alt={c.title}
                      className={styles.cardImg}
                      loading={idx === 0 ? 'eager' : 'lazy'}
                      decoding="async"
                      onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                    />
                  ) : (
                    <div className={styles.placeholder}>
                      <ImageMinus size={48} strokeWidth={1} color="#b9c0cc" />
                    </div>
                  )}
                  <span className={styles.typeBadge}>{hasPair ? 'До → После' : 'Кейс'}</span>
                  {c.images && c.images.length > 0 && (
                    <span className={styles.photoCount}>+{c.images.length} фото</span>
                  )}
                </div>
                <div className={styles.cardBody}>
                  <h3 className={styles.cardTitle}>{c.title}</h3>
                  {c.location && (
                    <p className={styles.cardLocation}>
                      <MapPin size={13} strokeWidth={2} />
                      <span>{c.location}</span>
                    </p>
                  )}
                  {c.description && (
                    <p className={styles.cardDescription}>{c.description}</p>
                  )}
                  <div className={styles.cardFooter}>
                    {c.price !== null && c.price !== undefined ? (
                      <span className={styles.price}>{c.price.toLocaleString('ru-RU')} ₽</span>
                    ) : (
                      <span className={styles.priceOnRequest}>Цена по запросу</span>
                    )}
                    <button
                      type="button"
                      className={styles.viewBtn}
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/cases/${c.id}`);
                      }}
                    >
                      Смотреть кейс <ArrowRight size={14} strokeWidth={2} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </main>
  );
}
