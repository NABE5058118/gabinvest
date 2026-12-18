import { useParams, useNavigate } from 'react-router-dom';
import { useState, useEffect, memo, useRef, useMemo, useCallback } from 'react';
import {
  Heart,
  MapPin,
  LayoutGrid,
  LandPlot,
  Home,
  ChevronLeft,
  ChevronRight,
  X,
  Share2,
  ZoomIn,
  MessageCircle,
} from 'lucide-react';
import { useFavorites } from '@context/FavoritesContext';
import { ObjectType } from '@utils/types';
import {
  getObjectDiscountPercent,
  getObjectOldPriceLabel,
  getObjectPriceLabel,
  getObjectPricePerSqmLabel,
} from '@utils/objectPrice';
import { api, getErrorMessage } from '@utils/api';
import Header from '@components/Header';
import ErrorState from '@components/ErrorState';
import LeadRequestModal, { type LeadRequestMode } from '@components/LeadRequestModal';
import styles from '@styles/ObjectPage.module.css';

const formatCurrency = (amount?: number) => {
  if (!amount) return null;
  return `${amount.toLocaleString('ru-RU')} ₽`;
};

const PRICE_INDICATOR_LABELS: Record<string, string> = {
  below_market: 'Ниже рынка',
  market: 'По рынку',
  above_market: 'Выше рынка',
};

const DESCRIPTION_PREVIEW_LIMIT = 320;

const ObjectPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const goBack = useCallback(() => {
    navigate('/', { replace: true });
  }, [navigate]);

  const [object, setObject] = useState<ObjectType | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [shareMessage, setShareMessage] = useState<string | null>(null);
  const [requestModal, setRequestModal] = useState<LeadRequestMode | null>(null);
  const touchStartX = useRef(0);
  const touchEndX = useRef(0);

  const { favoriteIds, toggleFavorite } = useFavorites();

  const fetchObject = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      // Cache-busting query keeps the object card fresh after a price change.
      const res = await api.get<ObjectType>(`/api/objects/${id}`, {
        params: { _: Date.now() },
      });
      setObject(res.data);
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Объект не найден'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- The request updates loading state and object data.
    fetchObject();
  }, [fetchObject]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSelectedImageIndex(0);
    setLightboxOpen(false);
    setDescriptionExpanded(false);
    setRequestModal(null);
  }, [id]);

  const allImages = useMemo(() => {
    if (!object) return [];
    return [
      ...(object.images || []).map((img) => img.url),
      ...(object.image && !object.images?.length ? [object.image] : []),
    ];
  }, [object]);

  const goTo = useCallback((index: number) => {
    if (allImages.length < 2) return;
    setSelectedImageIndex((prev) => {
      const next = (prev + index + allImages.length) % allImages.length;
      return next;
    });
  }, [allImages.length]);

  const prev = useCallback(() => goTo(-1), [goTo]);
  const next = useCallback(() => goTo(1), [goTo]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxOpen(false);
        return;
      }
      if (e.key === 'ArrowLeft') prev();
      if (e.key === 'ArrowRight') next();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [prev, next]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [lightboxOpen]);

  useEffect(() => {
    if (!shareMessage) return;
    const timer = window.setTimeout(() => setShareMessage(null), 2500);
    return () => window.clearTimeout(timer);
  }, [shareMessage]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = () => {
    if (!touchStartX.current || !touchEndX.current) return;
    const diff = touchStartX.current - touchEndX.current;
    if (Math.abs(diff) > 50) {
      if (diff > 0) {
        next();
      } else {
        prev();
      }
    }
    touchStartX.current = 0;
    touchEndX.current = 0;
  };

  const handleShare = useCallback(async () => {
    if (!object) return;
    const url = window.location.href;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title: object.title, url });
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setShareMessage('Ссылка скопирована');
      } else {
        setShareMessage('Не удалось скопировать ссылку');
      }
    } catch {
      // Пользователь мог отменить системное окно «Поделиться».
    }
  }, [object]);

  if (loading) {
    return (
      <div className={styles.page}>
        <Header onBack={goBack} />
        <div className={styles.content}>
          <span className={styles.srOnly}>Загрузка...</span>
          <div className={styles.skeletonLayout}>
            <div className={styles.skeletonGallery} />
            <div className={styles.skeletonInfo}>
              <div className={`${styles.skeletonLine} ${styles.skeletonLineShort}`} />
              <div className={styles.skeletonLine} />
              <div className={`${styles.skeletonLine} ${styles.skeletonLineShort}`} />
              <div className={styles.skeletonLine} />
              <div className={styles.skeletonPrice} />
              <div className={styles.skeletonGrid}>
                <div className={styles.skeletonTile} />
                <div className={styles.skeletonTile} />
                <div className={styles.skeletonTile} />
                <div className={styles.skeletonTile} />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error || !object) {
    return (
      <div className={styles.page}>
        <Header onBack={goBack} />
        <ErrorState title="Не удалось загрузить объект" description={error || undefined} onRetry={fetchObject} />
      </div>
    );
  }

  const isFav = favoriteIds.has(object.id);
  const mainImage = allImages[selectedImageIndex] || null;

  const currentPrice = getObjectPriceLabel(object);
  const oldPrice = getObjectOldPriceLabel(object);
  const showOldPrice = Boolean(oldPrice && oldPrice !== currentPrice);
  const discountPercent = showOldPrice ? getObjectDiscountPercent(object) : null;
  const pricePerSqm = getObjectPricePerSqmLabel(object);
  const showPricePerSqm = Boolean(pricePerSqm && pricePerSqm !== currentPrice);
  const priceIndicatorLabel = object.priceIndicator
    ? PRICE_INDICATOR_LABELS[object.priceIndicator]
    : null;

  const characteristics: Array<{ label: string; value: string }> = [];
  if (object.area !== undefined && object.area !== null) {
    characteristics.push({
      label: 'Площадь помещения',
      value: `${object.area.toLocaleString('ru-RU')} м²`,
    });
  }
  if (object.landArea !== undefined && object.landArea !== null) {
    characteristics.push({
      label: 'Площадь ЗУ',
      value: `${object.landArea.toLocaleString('ru-RU')} м²`,
    });
  }
  if (object.paybackYears) {
    characteristics.push({
      label: 'Окупаемость',
      value: `${object.paybackYears} лет`,
    });
  }
  if (object.monthlyRent) {
    characteristics.push({
      label: 'Арендный поток',
      value: `${formatCurrency(object.monthlyRent)}/мес`,
    });
  }
  if (object.annualRevenue) {
    characteristics.push({
      label: 'Годовая выручка',
      value: formatCurrency(object.annualRevenue) || '',
    });
  }
  if (object.leaseEndYear) {
    characteristics.push({
      label: 'Окончание договора',
      value: `${object.leaseEndYear} г.`,
    });
  }
  if (object.cadastreNumber) {
    characteristics.push({
      label: 'Кадастровый номер',
      value: object.cadastreNumber,
    });
  }

  const description = object.description?.trim();
  const canCollapseDescription = Boolean(description && description.length > DESCRIPTION_PREVIEW_LIMIT);

  const openLightbox = () => {
    if (mainImage) setLightboxOpen(true);
  };

  const renderActions = () => (
    <div className={styles.actions}>
      <button
        type="button"
        className={styles.primaryBtn}
        onClick={() => setRequestModal('consultation')}
      >
        Оставить заявку
      </button>
      <button
        type="button"
        className={styles.secondaryBtn}
        onClick={() => setRequestModal('presentation')}
      >
        Запросить презентацию
      </button>
      <button
        type="button"
        className={styles.managerLink}
        onClick={() => setRequestModal('manager')}
      >
        <MessageCircle size={16} strokeWidth={2} />
        Связаться с менеджером
      </button>
    </div>
  );

  return (
    <main className={styles.page}>
      <Header onBack={goBack}>
        <button
          type="button"
          className={styles.headerBtn}
          onClick={handleShare}
          aria-label="Поделиться объектом"
          title="Поделиться"
        >
          <Share2 size={22} strokeWidth={2} />
        </button>
        <button
          type="button"
          className={`${styles.headerBtn} ${isFav ? styles.favoriteActive : ''}`}
          onClick={() => toggleFavorite(object.id)}
          aria-label={isFav ? 'Убрать из избранного' : 'Добавить в избранное'}
          aria-pressed={isFav}
        >
          <Heart size={22} strokeWidth={2} fill={isFav ? '#ff0000' : 'none'} />
        </button>
      </Header>

      {shareMessage && (
        <div className={styles.shareToast} role="status" aria-live="polite">
          {shareMessage}
        </div>
      )}

      <div className={styles.content}>
        <div className={styles.layout}>
          <section className={styles.galleryCard}>
            <div
              className={styles.image}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
            >
              {mainImage ? (
                <button
                  type="button"
                  className={styles.imageButton}
                  onClick={openLightbox}
                  aria-label="Открыть фото на весь экран"
                >
                  <img
                    src={mainImage}
                    alt={object.title}
                    className={styles.objectImg}
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = 'none';
                    }}
                  />
                  <span className={styles.zoomHint} aria-hidden="true">
                    <ZoomIn size={16} strokeWidth={2} />
                  </span>
                </button>
              ) : (
                <div className={styles.placeholder}>
                  <LayoutGrid size={64} strokeWidth={1} color="#b9c0cc" />
                </div>
              )}

              {object.isHot && (
                <span className={styles.hotBadge}>Горячий объект</span>
              )}

              {allImages.length > 1 && (
                <>
                  <span className={styles.imageCounter}>
                    {selectedImageIndex + 1} / {allImages.length}
                  </span>
                  <button
                    type="button"
                    className={`${styles.navBtn} ${styles.navPrev}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      prev();
                    }}
                    aria-label="Предыдущее фото"
                  >
                    <ChevronLeft size={22} strokeWidth={2} />
                  </button>
                  <button
                    type="button"
                    className={`${styles.navBtn} ${styles.navNext}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      next();
                    }}
                    aria-label="Следующее фото"
                  >
                    <ChevronRight size={22} strokeWidth={2} />
                  </button>
                </>
              )}
            </div>

            {allImages.length > 1 && (
              <div className={styles.thumbnails} aria-label="Фотографии объекта">
                {allImages.map((url, i) => (
                  <button
                    key={`${url}-${i}`}
                    type="button"
                    className={`${styles.thumb} ${i === selectedImageIndex ? styles.thumbActive : ''}`}
                    onClick={() => setSelectedImageIndex(i)}
                    aria-label={`Фото ${i + 1} из ${allImages.length}`}
                    aria-pressed={i === selectedImageIndex}
                  >
                    <img src={url} alt="" className={styles.thumbImg} loading="lazy" decoding="async" />
                  </button>
                ))}
              </div>
            )}
          </section>

          <aside className={styles.infoCard}>
            <div className={styles.metaChips}>
              {object.dealType === 'rent' ? (
                <span className={`${styles.metaChip} ${styles.dealTypeRent}`}>
                  <Home size={14} strokeWidth={2} /> Аренда
                </span>
              ) : (
                <span className={`${styles.metaChip} ${styles.dealTypeSale}`}>
                  <LandPlot size={14} strokeWidth={2} /> Продажа
                </span>
              )}
              <span className={styles.metaChip}>{object.type}</span>
            </div>

            <h1 className={styles.title}>{object.title}</h1>
            {object.location && (
              <p className={styles.location}>
                <MapPin size={15} strokeWidth={2} />
                <span>{object.location}</span>
              </p>
            )}

            <div className={styles.priceBlock}>
              <div className={styles.priceGroup}>
                {showOldPrice && (
                  <span className={styles.oldPrice} aria-label={`Старая цена: ${oldPrice}`}>
                    {oldPrice}
                  </span>
                )}
                <div className={styles.price}>{currentPrice}</div>
              </div>
              {(discountPercent !== null || priceIndicatorLabel) && (
                <div className={styles.priceMeta}>
                  {discountPercent !== null && (
                    <span className={styles.discountBadge}>−{discountPercent}%</span>
                  )}
                  {priceIndicatorLabel && object.priceIndicator && (
                    <span className={`${styles.priceIndicator} ${styles[object.priceIndicator]}`}>
                      {priceIndicatorLabel}
                    </span>
                  )}
                </div>
              )}
              {showPricePerSqm && (
                <div className={styles.pricePerSqm}>{pricePerSqm}</div>
              )}
            </div>

            {characteristics.length > 0 && (
              <div className={styles.characteristics}>
                <h2 className={styles.characteristicsTitle}>Характеристики</h2>
                <div className={styles.characteristicsGrid}>
                  {characteristics.map((item) => (
                    <div key={item.label} className={styles.characteristic}>
                      <span className={styles.characteristicLabel}>{item.label}</span>
                      <span className={styles.characteristicValue}>{item.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {renderActions()}
          </aside>
        </div>

        {description && (
          <section className={styles.descriptionCard}>
            <h2 className={styles.descriptionTitle}>Описание</h2>
            <p
              className={`${styles.descriptionText} ${
                canCollapseDescription && !descriptionExpanded ? styles.descriptionCollapsed : ''
              }`}
            >
              {description}
            </p>
            {canCollapseDescription && (
              <button
                type="button"
                className={styles.descriptionToggle}
                onClick={() => setDescriptionExpanded((value) => !value)}
              >
                {descriptionExpanded ? 'Свернуть' : 'Показать полностью'}
              </button>
            )}
          </section>
        )}
      </div>

      {requestModal && (
        <LeadRequestModal
          mode={requestModal}
          object={{ id: object.id, title: object.title, location: object.location }}
          onClose={() => setRequestModal(null)}
        />
      )}

      {lightboxOpen && mainImage && (
        <div
          className={styles.lightbox}
          role="dialog"
          aria-modal="true"
          aria-label="Просмотр фото"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            className={styles.lightboxClose}
            onClick={(e) => {
              e.stopPropagation();
              setLightboxOpen(false);
            }}
            aria-label="Закрыть просмотр"
          >
            <X size={24} strokeWidth={2} />
          </button>
          {allImages.length > 1 && (
            <button
              type="button"
              className={`${styles.lightboxNav} ${styles.lightboxPrev}`}
              onClick={(e) => {
                e.stopPropagation();
                prev();
              }}
              aria-label="Предыдущее фото"
            >
              <ChevronLeft size={28} strokeWidth={2} />
            </button>
          )}
          <img
            src={mainImage}
            alt={object.title}
            className={styles.lightboxImg}
            onClick={(e) => e.stopPropagation()}
          />
          {allImages.length > 1 && (
            <>
              <span className={styles.lightboxCounter}>
                {selectedImageIndex + 1} / {allImages.length}
              </span>
              <button
                type="button"
                className={`${styles.lightboxNav} ${styles.lightboxNext}`}
                onClick={(e) => {
                  e.stopPropagation();
                  next();
                }}
                aria-label="Следующее фото"
              >
                <ChevronRight size={28} strokeWidth={2} />
              </button>
            </>
          )}
        </div>
      )}
    </main>
  );
};

export default memo(ObjectPage);
