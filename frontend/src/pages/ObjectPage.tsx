import { useParams, useNavigate } from 'react-router-dom';
import { useState, useEffect, memo, useRef, useMemo, useCallback } from 'react';
import { Heart, MapPin, LayoutGrid, Users, Calendar, FileText, Wrench, Percent, TrendingUp, LandPlot, Home } from 'lucide-react';
import { useFavorites } from '@context/FavoritesContext';
import { ObjectType } from '@utils/types';
import { api, getErrorMessage } from '@utils/api';
import Header from '@components/Header';
import ErrorState from '@components/ErrorState';
import styles from '@styles/ObjectPage.module.css';

const formatDate = (dateStr?: string) => {
  if (!dateStr) return null;
  return new Date(dateStr).toLocaleDateString('ru-RU');
};

const formatCurrency = (amount?: number) => {
  if (!amount) return null;
  return `${amount.toLocaleString('ru-RU')} ₽`;
};

const PRICE_INDICATOR_LABELS: Record<string, string> = {
  below_market: 'Ниже рынка',
  market: 'По рынку',
  above_market: 'Выше рынка',
};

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
  const touchStartX = useRef(0);
  const touchEndX = useRef(0);

  const { favoriteIds, toggleFavorite } = useFavorites();

  const fetchObject = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<ObjectType>(`/api/objects/${id}`);
      setObject(res.data);
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Объект не найден'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchObject();
  }, [fetchObject]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSelectedImageIndex(0);
  }, [id]);

  const allImages = useMemo(() => {
    if (!object) return [];
    return [
      ...(object.images || []).map((img) => img.url),
      ...(object.image && !object.images?.length ? [object.image] : []),
    ];
  }, [object]);

  const goTo = useCallback((index: number) => {
    setSelectedImageIndex((prev) => {
      const next = (prev + index + allImages.length) % allImages.length;
      return next;
    });
  }, [allImages.length]);

  const prev = useCallback(() => goTo(-1), [goTo]);
  const next = useCallback(() => goTo(1), [goTo]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') prev();
      if (e.key === 'ArrowRight') next();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [prev, next]);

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

  if (loading) {
    return (
      <div className={styles.page}>
        <div className={styles.error}>Загрузка...</div>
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

  const renderPrice = () => {
    if (object.priceLabel) {
      return <div className={styles.price}>{object.priceLabel}</div>;
    }
    if (object.dealType === 'rent') {
      if (object.pricePerSqmMin !== undefined && object.pricePerSqmMin !== null && object.pricePerSqm !== undefined && object.pricePerSqm !== null) {
        return (
          <div className={styles.price}>
            от {object.pricePerSqmMin.toLocaleString('ru-RU')} ₽/м²
          </div>
        );
      }
      if (object.pricePerSqm !== undefined && object.pricePerSqm !== null) {
        return (
          <div className={styles.price}>
            {object.pricePerSqm.toLocaleString('ru-RU')} ₽/м²
          </div>
        );
      }
      return <div className={styles.price}>Цена по запросу</div>;
    }
    // Sale
    if (object.price !== undefined && object.price !== null) {
      return <div className={styles.price}>{object.price.toLocaleString('ru-RU')} ₽</div>;
    }
    return <div className={styles.price}>Цена по запросу</div>;
  };

  return (
    <main className={styles.page}>
      <Header onBack={goBack}>
        <button
          className={styles.favoriteBtn}
          onClick={() => toggleFavorite(object.id)}
          aria-label={isFav ? 'Убрать из избранного' : 'Добавить в избранное'}
        >
          <Heart size={24} strokeWidth={2} fill={isFav ? '#ff0000' : 'none'} />
        </button>
      </Header>

      <div
        className={styles.sliderContainer}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <div className={styles.image}>
          {mainImage ? (
            <img
              src={mainImage}
              alt={object.title}
              className={styles.objectImg}
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = 'none';
              }}
            />
          ) : (
            <div className={styles.placeholder}>
              <LayoutGrid size={64} strokeWidth={1} color="#ccc" />
            </div>
          )}
        </div>

        {allImages.length > 1 && (
          <div className={styles.sliderDots}>
            {allImages.map((_, i) => (
              <button
                key={i}
                type="button"
                className={`${styles.dot} ${i === selectedImageIndex ? styles.dotActive : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedImageIndex(i);
                }}
                aria-label={`Фото ${i + 1} из ${allImages.length}`}
                aria-pressed={i === selectedImageIndex}
              />
            ))}
          </div>
        )}
      </div>

      <div className={styles.content}>
        <h1 className={styles.title}>{object.title}</h1>
        <p className={styles.location}>
          <MapPin size={14} strokeWidth={2} />
          {object.location}
        </p>

        <div className={styles.dealType}>
          {object.dealType === 'rent' ? (
            <span className={styles.dealTypeRent}><Home size={14} strokeWidth={2} /> Аренда</span>
          ) : (
            <span className={styles.dealTypeSale}><LandPlot size={14} strokeWidth={2} /> Продажа</span>
          )}
        </div>

        <div className={styles.priceRow}>
          {renderPrice()}
          {object.priceIndicator && PRICE_INDICATOR_LABELS[object.priceIndicator] && (
            <div className={`${styles.priceIndicator} ${styles[object.priceIndicator]}`}>
              {PRICE_INDICATOR_LABELS[object.priceIndicator]}
            </div>
          )}
        </div>

        <div className={styles.badges}>
          <span className={styles.badge}>{object.type}</span>
          {object.area !== undefined && object.area !== null && (
            <span className={styles.badge}>Площадь помещения: {object.area} м²</span>
          )}
          {object.landArea !== undefined && object.landArea !== null && (
            <span className={styles.badge}>Площадь ЗУ: {object.landArea} м²</span>
          )}
          {object.cadastreNumber && (
            <span className={styles.badge}>Кадастровый номер: {object.cadastreNumber}</span>
          )}
          {object.paybackYears && (
            <span className={styles.badge}>Окупаемость: {object.paybackYears} лет</span>
          )}
          {object.monthlyRent && (
            <span className={styles.badge}>Арендный поток: {formatCurrency(object.monthlyRent)}/мес</span>
          )}
          {object.annualRevenue && (
            <span className={styles.badge}>Годовая выручка: {formatCurrency(object.annualRevenue)}</span>
          )}
          {object.leaseEndYear && (
            <span className={styles.badge}>Окончание договора: {object.leaseEndYear} г.</span>
          )}
        </div>

        {object.anchorTenantName && (
          <div className={styles.anchorTenantSection}>
            <h3><Users size={16} strokeWidth={2} /> Арендаторы</h3>
            <div className={styles.anchorTenant}>
              Якорный арендатор: <strong>{object.anchorTenantName}</strong>
            </div>
          </div>
        )}

        {object.tenants && object.tenants.length > 0 && (
          <div className={styles.section}>
            <h3><Users size={16} strokeWidth={2} /> Арендаторы ({object.tenants.length})</h3>
            <div className={styles.tenantList}>
              {object.tenants.map((tenant) => (
                <div key={tenant.id} className={styles.tenantItem}>
                  <span className={styles.tenantName}>{tenant.name}</span>
                  {tenant.isAnchor && <span className={styles.anchorBadge}>Якорный</span>}
                  {tenant.category && <span className={styles.tenantCategory}>{tenant.category}</span>}
                </div>
              ))}
            </div>
          </div>
        )}

        {object.leases && object.leases.length > 0 && (
          <div className={styles.section}>
            <h3><Calendar size={16} strokeWidth={2} /> Договоры аренды</h3>
            <div className={styles.leaseList}>
              {object.leases.map((lease) => (
                <div key={lease.id} className={styles.leaseItem}>
                  <div className={styles.leaseTenant}>{lease.tenant.name}</div>
                  <div className={styles.leaseDates}>
                    {formatDate(lease.startDate)} — {formatDate(lease.endDate)}
                  </div>
                  <div className={styles.leaseRent}>
                    {formatCurrency(lease.monthlyRent)}/мес
                    {!lease.isFixed && lease.percentOfTurnover && (
                      <span className={styles.leasePercent}> + {lease.percentOfTurnover}% от товарооборота</span>
                    )}
                  </div>
                  {lease.indexationPercent && (
                    <div className={styles.leaseIndexation}>
                      Индексация: +{lease.indexationPercent}% в год
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {object.expenses && object.expenses.length > 0 && (
          <div className={styles.section}>
            <h3><TrendingUp size={16} strokeWidth={2} /> Расходы</h3>
            <div className={styles.expenseList}>
              {object.expenses.map((expense) => (
                <div key={expense.id} className={styles.expenseItem}>
                  <span className={styles.expenseName}>{expense.name}</span>
                  <span className={styles.expenseAmount}>{formatCurrency(expense.amount)}</span>
                  <div className={styles.expenseTags}>
                    {expense.compensatedByTenant && (
                      <span className={styles.expenseTag}>Компенсируется арендатором</span>
                    )}
                    {expense.ownerOnly && (
                      <span className={`${styles.expenseTag} ${styles.ownerExpense}`}>На собственнике</span>
                    )}
                  </div>
                  {expense.note && <div className={styles.expenseNote}>{expense.note}</div>}
                </div>
              ))}
            </div>
          </div>
        )}

        {object.legalConstraints && object.legalConstraints.length > 0 && (
          <div className={styles.section}>
            <h3><FileText size={16} strokeWidth={2} /> Юридические нюансы</h3>
            <div className={styles.constraintList}>
              {object.legalConstraints.map((constraint) => (
                <div key={constraint.id} className={styles.constraintItem}>
                  <span className={styles.constraintType}>{constraint.type}</span>
                  <p className={styles.constraintDesc}>{constraint.description}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {object.engineeringSpec && (
          <div className={styles.section}>
            <h3><Wrench size={16} strokeWidth={2} /> Инженерные мощности</h3>
            <div className={styles.engineeringGrid}>
              {object.engineeringSpec.electricityKw && (
                <div className={styles.engineeringItem}>
                  <span className={styles.engineeringLabel}>Электричество</span>
                  <span className={styles.engineeringValue}>{object.engineeringSpec.electricityKw} кВт</span>
                </div>
              )}
              {object.engineeringSpec.waterParams && (
                <div className={styles.engineeringItem}>
                  <span className={styles.engineeringLabel}>Вода</span>
                  <span className={styles.engineeringValue}>{object.engineeringSpec.waterParams}</span>
                </div>
              )}
              {object.engineeringSpec.gasParams && (
                <div className={styles.engineeringItem}>
                  <span className={styles.engineeringLabel}>Газ</span>
                  <span className={styles.engineeringValue}>{object.engineeringSpec.gasParams} (отопление)</span>
                </div>
              )}
            </div>
          </div>
        )}

        {object.vatRate && (
          <div className={styles.section}>
            <h3><Percent size={16} strokeWidth={2} /> НДС</h3>
            <div className={styles.vatInfo}>
              <span className={styles.vatRate}>НДС {object.vatRate.rate}%</span>
              {object.vatRate.note && <span className={styles.vatNote}>{object.vatRate.note}</span>}
            </div>
          </div>
        )}

        {object.placement && (
          <div className={styles.section}>
            <h3>Размещение</h3>
            <div className={styles.placementInfo}>
              <span className={styles.placementType}>
                {object.placement.type === 'exclusive' ? 'Эксклюзив' : object.placement.type === 'paid' ? 'Платное' : 'Стандартное'}
              </span>
              {object.placement.price && (
                <span className={styles.placementPrice}>{formatCurrency(object.placement.price)}</span>
              )}
              {object.placement.isExclusive && (
                <span className={styles.exclusiveBadge}>Эксклюзивное размещение</span>
              )}
            </div>
          </div>
        )}

        {object.description && (
          <div className={styles.description}>
            <h2>Описание</h2>
            <p>{object.description}</p>
          </div>
        )}

      <div className={styles.actions}>
        <div className={styles.actionRow}>
          <button className={styles.primaryBtn} onClick={() => navigate(`/objects/${id}/offer`)}>
            Коммерческое предложение
          </button>
          <button className={styles.secondaryBtn} onClick={() => navigate(`/objects/${id}/lead`)}>
            Оставить заявку
          </button>
        </div>
        <button className={styles.managerLink} onClick={() => navigate(`/objects/${id}/lead`)}>
          Связаться с менеджером
        </button>
      </div>
      </div>
    </main>
  );
};

export default memo(ObjectPage);
