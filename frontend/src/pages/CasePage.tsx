import { useParams, useNavigate } from 'react-router-dom';
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Image,
  BuildingComplex,
  MapPin,
  Share2,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronsLeftRight,
  Maximize2,
} from 'lucide-react';
import { api } from '@utils/api';
import ErrorState from '@components/ErrorState';
import Header from '@components/Header';
import styles from '@styles/CasePage.module.css';

type CaseItem = {
  id: string;
  title: string;
  description?: string | null;
  location?: string | null;
  price?: number | null;
  imageBefore?: string | null;
  imageAfter?: string | null;
  images?: Array<{ id: string; url: string; sort: number }>;
  createdAt: string;
  updatedAt: string;
};

type GalleryImage = {
  url: string;
  label?: string;
};

const DESCRIPTION_PREVIEW_LIMIT = 320;

export default function CasePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [caseItem, setCaseItem] = useState<CaseItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [comparePosition, setComparePosition] = useState(50);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [shareMessage, setShareMessage] = useState<string | null>(null);
  const compareRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    if (!id) return;
    api.get<CaseItem>(`/api/cases/${id}`)
      .then((r) => r.data)
      .then(setCaseItem)
      .catch(() => setError('Не удалось загрузить кейс'))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setComparePosition(50);
    setDescriptionExpanded(false);
    setLightboxIndex(null);
  }, [id]);

  const galleryImages = useMemo<GalleryImage[]>(() => {
    if (!caseItem) return [];
    const list: GalleryImage[] = [];
    if (caseItem.imageBefore) list.push({ url: caseItem.imageBefore, label: 'До' });
    if (caseItem.imageAfter) list.push({ url: caseItem.imageAfter, label: 'После' });
    (caseItem.images || []).forEach((img) => list.push({ url: img.url }));
    return list;
  }, [caseItem]);

  const closeLightbox = useCallback(() => setLightboxIndex(null), []);
  const nextLightbox = useCallback(() => {
    setLightboxIndex((prev) => {
      if (prev === null || galleryImages.length === 0) return prev;
      return (prev + 1) % galleryImages.length;
    });
  }, [galleryImages.length]);
  const prevLightbox = useCallback(() => {
    setLightboxIndex((prev) => {
      if (prev === null || galleryImages.length === 0) return prev;
      return (prev - 1 + galleryImages.length) % galleryImages.length;
    });
  }, [galleryImages.length]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowLeft') prevLightbox();
      if (e.key === 'ArrowRight') nextLightbox();
    };
    window.addEventListener('keydown', handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [lightboxIndex, closeLightbox, prevLightbox, nextLightbox]);

  useEffect(() => {
    if (!shareMessage) return;
    const timer = window.setTimeout(() => setShareMessage(null), 2500);
    return () => window.clearTimeout(timer);
  }, [shareMessage]);

  const handleShare = useCallback(async () => {
    if (!caseItem) return;
    const url = window.location.href;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title: caseItem.title, url });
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
  }, [caseItem]);

  const updateCompareFromClientX = useCallback((clientX: number) => {
    const element = compareRef.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    if (rect.width === 0) return;
    const percent = ((clientX - rect.left) / rect.width) * 100;
    setComparePosition(Math.min(100, Math.max(0, percent)));
  }, []);

  const handleComparePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateCompareFromClientX(e.clientX);
  };

  const handleComparePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    updateCompareFromClientX(e.clientX);
  };

  const handleComparePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Захват мог уже быть снят браузером.
    }
  };

  const handleCompareKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setComparePosition((value) => Math.max(0, value - 5));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setComparePosition((value) => Math.min(100, value + 5));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setComparePosition(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setComparePosition(100);
    }
  };

  if (loading) {
    return (
      <main className={styles.page}>
        <Header onBack={() => navigate('/cases')} title="Кейс" />
        <div className={styles.skeleton}>
          <div className={styles.skeletonImage} />
          <div className={styles.skeletonBody}>
            <div className={styles.skeletonLine} />
            <div className={styles.skeletonLine} />
            <div className={styles.skeletonLineShort} />
          </div>
        </div>
      </main>
    );
  }

  if (error || !caseItem) {
    return (
      <main className={styles.page}>
        <Header onBack={() => navigate('/cases')} title="Кейс" />
        <ErrorState title={error || 'Кейс не найден'} onRetry={() => window.location.reload()} />
      </main>
    );
  }

  const hasPrice = caseItem.price !== null && caseItem.price !== undefined;
  const hasMeta = Boolean(caseItem.location) || hasPrice;
  const hasPair = Boolean(caseItem.imageBefore && caseItem.imageAfter);
  const singleImage = caseItem.imageBefore || caseItem.imageAfter || caseItem.images?.[0]?.url;
  const singleLabel = caseItem.imageBefore ? 'До' : caseItem.imageAfter ? 'После' : null;
  const singleImageIndex = singleImage
    ? Math.max(0, galleryImages.findIndex((image) => image.url === singleImage))
    : -1;
  const extraImagesOffset = (caseItem.imageBefore ? 1 : 0) + (caseItem.imageAfter ? 1 : 0);
  const description = caseItem.description?.trim();
  const canCollapseDescription = Boolean(
    description && description.length > DESCRIPTION_PREVIEW_LIMIT
  );
  const lightboxImage = lightboxIndex !== null ? galleryImages[lightboxIndex] : null;
  const showAfterOnly = comparePosition < 50;

  return (
    <main className={styles.page}>
      <Header onBack={() => navigate('/cases')} title="Кейс">
        <button
          type="button"
          className={styles.headerBtn}
          onClick={handleShare}
          aria-label="Поделиться кейсом"
          title="Поделиться"
        >
          <Share2 size={22} strokeWidth={2} />
        </button>
      </Header>

      {shareMessage && (
        <div className={styles.shareToast} role="status" aria-live="polite">
          {shareMessage}
        </div>
      )}

      <div className={styles.content}>
        <section className={styles.visual}>
          {hasPair ? (
            <>
              <div
                ref={compareRef}
                className={styles.compare}
                onPointerDown={handleComparePointerDown}
                onPointerMove={handleComparePointerMove}
                onPointerUp={handleComparePointerEnd}
                onPointerCancel={handleComparePointerEnd}
              >
                <img
                  src={caseItem.imageAfter || ''}
                  alt={`После: ${caseItem.title}`}
                  className={styles.compareImg}
                  draggable={false}
                />
                <div
                  className={styles.compareBefore}
                  style={{ clipPath: `inset(0 ${100 - comparePosition}% 0 0)` }}
                >
                  <img
                    src={caseItem.imageBefore || ''}
                    alt={`До: ${caseItem.title}`}
                    className={styles.compareImg}
                    draggable={false}
                  />
                </div>
                <span className={`${styles.compareLabel} ${styles.compareLabelBefore}`}>До</span>
                <span className={`${styles.compareLabel} ${styles.compareLabelAfter}`}>После</span>
                <div
                  className={styles.compareHandle}
                  style={{ left: `${comparePosition}%` }}
                  role="slider"
                  tabIndex={0}
                  aria-label="Сравнение фото до и после"
                  aria-orientation="horizontal"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(comparePosition)}
                  onKeyDown={handleCompareKeyDown}
                >
                  <span className={styles.compareHandleLine} aria-hidden="true" />
                  <span className={styles.compareKnob} aria-hidden="true">
                    <ChevronsLeftRight size={18} strokeWidth={2} />
                  </span>
                </div>
              </div>
              <div className={styles.compareControls}>
                <button
                  type="button"
                  className={styles.compareToggle}
                  onClick={() => setComparePosition(showAfterOnly ? 100 : 0)}
                >
                  {showAfterOnly ? 'Показать «До»' : 'Показать «После»'}
                </button>
                <span className={styles.compareHint}>Потяните ползунок, чтобы сравнить</span>
                <button
                  type="button"
                  className={styles.expandBtn}
                  onClick={() => setLightboxIndex(0)}
                  aria-label="Открыть фото на весь экран"
                  title="Открыть на весь экран"
                >
                  <Maximize2 size={18} strokeWidth={2} />
                </button>
              </div>
            </>
          ) : singleImage ? (
            <div className={styles.singleImageWrap}>
              <button
                type="button"
                className={styles.singleImageBtn}
                onClick={() => setLightboxIndex(singleImageIndex >= 0 ? singleImageIndex : 0)}
                aria-label="Открыть фото на весь экран"
              >
                <img
                  src={singleImage}
                  alt={singleLabel ? `${singleLabel}: ${caseItem.title}` : caseItem.title}
                  className={styles.singleImage}
                />
                <span className={styles.zoomHint} aria-hidden="true">
                  <Maximize2 size={16} strokeWidth={2} />
                </span>
              </button>
              {singleLabel && <span className={styles.pairLabel}>{singleLabel}</span>}
            </div>
          ) : (
            <div className={styles.singleImageWrap}>
              <div className={styles.placeholder}>
                <Image size={48} strokeWidth={1} color="#b9c0cc" />
                <span>Фото скоро появятся</span>
              </div>
            </div>
          )}
        </section>

        <section className={styles.info}>
          <h1 className={styles.title}>{caseItem.title}</h1>
          {hasMeta && (
            <div className={styles.metaList}>
              {caseItem.location && (
                <div className={styles.metaRow}>
                  <MapPin size={15} strokeWidth={2} />
                  <span>{caseItem.location}</span>
                </div>
              )}
              {hasPrice && (
                <div className={`${styles.metaRow} ${styles.priceRow}`}>
                  <BuildingComplex size={15} strokeWidth={2} />
                  <span>{caseItem.price!.toLocaleString('ru-RU')} ₽</span>
                </div>
              )}
            </div>
          )}
          {description && (
            <div className={styles.description}>
              <h3 className={styles.descriptionTitle}>Описание</h3>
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
            </div>
          )}
        </section>

        {(caseItem.images && caseItem.images.length > 0) && (
          <section className={styles.gallery}>
            <h3 className={styles.galleryTitle}>
              Дополнительные фото
              <span className={styles.galleryCount}>{caseItem.images.length}</span>
            </h3>
            <div className={styles.galleryGrid}>
              {caseItem.images.map((img: { id: string; url: string }, idx: number) => (
                <button
                  key={img.id}
                  type="button"
                  className={styles.galleryItem}
                  onClick={() => setLightboxIndex(extraImagesOffset + idx)}
                  aria-label={`Открыть фото ${idx + 1}`}
                >
                  <img
                    src={img.url}
                    alt={caseItem.title}
                    className={styles.galleryImg}
                    loading="lazy"
                    decoding="async"
                  />
                </button>
              ))}
            </div>
          </section>
        )}
      </div>

      {lightboxIndex !== null && lightboxImage && (
        <div
          className={styles.lightbox}
          role="dialog"
          aria-modal="true"
          aria-label="Просмотр фото"
          onClick={closeLightbox}
        >
          <button
            type="button"
            className={styles.lightboxClose}
            onClick={(e) => {
              e.stopPropagation();
              closeLightbox();
            }}
            aria-label="Закрыть просмотр"
          >
            <X size={24} strokeWidth={2} />
          </button>
          {galleryImages.length > 1 && (
            <button
              type="button"
              className={`${styles.lightboxNav} ${styles.lightboxPrev}`}
              onClick={(e) => {
                e.stopPropagation();
                prevLightbox();
              }}
              aria-label="Предыдущее фото"
            >
              <ChevronLeft size={28} strokeWidth={2} />
            </button>
          )}
          <img
            src={lightboxImage.url}
            alt={lightboxImage.label ? `${lightboxImage.label}: ${caseItem.title}` : caseItem.title}
            className={styles.lightboxImg}
            onClick={(e) => e.stopPropagation()}
          />
          {lightboxImage.label && (
            <span className={styles.lightboxLabel}>{lightboxImage.label}</span>
          )}
          {galleryImages.length > 1 && (
            <>
              <span className={styles.lightboxCounter}>
                {lightboxIndex + 1} / {galleryImages.length}
              </span>
              <button
                type="button"
                className={`${styles.lightboxNav} ${styles.lightboxNext}`}
                onClick={(e) => {
                  e.stopPropagation();
                  nextLightbox();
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
}
