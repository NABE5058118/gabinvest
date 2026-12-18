import { Trash2 } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Header from '@components/Header';
import Toast, { type ToastMessage } from '@components/Toast';
import { adminApi, getErrorMessage } from '@utils/adminApi';
import { CITIES, OBJECT_TYPES } from '../../data/cities';
import styles from '@styles/AdminObjectForm.module.css';

type ObjectItem = {
  id: string;
  title: string;
  dealType: 'sale' | 'rent';
  type: string;
  price?: number | null;
  priceLabel?: string | null;
  pricePerSqm?: number | null;
  pricePerSqmMin?: number | null;
  location: string;
  city?: string;
  area?: number | null;
  landArea?: number | null;
  cadastreNumber?: string | null;
  paybackYears?: number | null;
  monthlyRent?: number;
  annualRevenue?: number;
  leaseEndYear?: number | null;
  priceIndicator?: string;
  isHot?: boolean;
  description?: string;
  image?: string;
  images?: Array<{ id: string; url: string; sort: number }>;
  moderation?: { status: string };
  placement?: { type: string; price?: number; isExclusive: boolean };
};

export default function AdminObjectForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    title: '',
    dealType: 'sale' as 'sale' | 'rent',
    type: 'Офис',
    price: '',
    priceLabel: '',
    pricePerSqm: '',
    pricePerSqmMin: '',
    priceMode: 'hasPrice' as 'hasPrice' | 'onRequest',
    location: '',
    city: '',
    area: '',
    landArea: '',
    cadastreNumber: '',
    paybackYears: '',
    monthlyRent: '',
    annualRevenue: '',
    leaseEndYear: '',
    priceIndicator: '',
    isHot: false,
    description: '',
  });
  const [moderationStatus, setModerationStatus] = useState('pending');
  const [placementType, setPlacementType] = useState('standard');
  const [placementPrice, setPlacementPrice] = useState('');
  const [isExclusive, setIsExclusive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [loading, setLoading] = useState(false);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [existingImages, setExistingImages] = useState<Array<{ id: string; url: string }>>([]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSuccess(null);
    setError(null);
    setFieldErrors({});
    setToast(null);
  }, [form.title, form.dealType, form.type, form.price, form.priceLabel, form.pricePerSqm, form.pricePerSqmMin, form.location, form.area, form.landArea]);

  useEffect(() => {
    if (id && id !== 'new') {
      adminApi.get(`/api/admin/objects/${id}`)
        .then((r) => r.data)
        .then((data: ObjectItem) => {
          const hasPriceLabel = data.priceLabel && data.priceLabel.trim() !== '';
          const hasNumericPrice = data.dealType === 'rent'
            ? (data.pricePerSqm !== null && data.pricePerSqm !== undefined)
            : (data.price !== null && data.price !== undefined);

          setForm({
            title: data.title,
            dealType: data.dealType || 'sale',
            type: data.type,
            price: data.price ? String(data.price) : '',
            priceLabel: data.priceLabel || '',
            pricePerSqm: data.pricePerSqm ? String(data.pricePerSqm) : '',
            pricePerSqmMin: data.pricePerSqmMin ? String(data.pricePerSqmMin) : '',
            priceMode: hasPriceLabel ? 'onRequest' : (hasNumericPrice ? 'hasPrice' : 'hasPrice'),
            location: data.location,
            city: data.city || '',
            area: data.area ? String(data.area) : '',
            landArea: data.landArea ? String(data.landArea) : '',
            cadastreNumber: data.cadastreNumber || '',
            paybackYears: data.paybackYears ? String(data.paybackYears) : '',
            monthlyRent: data.monthlyRent ? String(data.monthlyRent) : '',
            annualRevenue: data.annualRevenue ? String(data.annualRevenue) : '',
            leaseEndYear: data.leaseEndYear ? String(data.leaseEndYear) : '',
            priceIndicator: data.priceIndicator || '',
            isHot: Boolean(data.isHot),
            description: data.description || '',
          });
        setExistingImages((data.images || []).map((img: { id: string; url: string }) => ({ id: img.id, url: img.url })));
          if (data.moderation) setModerationStatus(data.moderation.status);
          if (data.placement) {
            setPlacementType(data.placement.type);
            setPlacementPrice(data.placement.price ? String(data.placement.price) : '');
            setIsExclusive(data.placement.isExclusive);
          }
        })
        .catch(() => setError('Ошибка загрузки'));
    }
  }, [id]);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setImageFiles((prev) => [...prev, ...files]);
    setImagePreviews((prev) => [...prev, ...files.map((f) => URL.createObjectURL(f))]);
  };

  const uploadImages = async (objectId: string): Promise<void> => {
    if (!imageFiles.length) return;
    const maxBytes = 20 * 1024 * 1024;
    const tooLarge = imageFiles.find((file) => file.size > maxBytes);
    if (tooLarge) {
      throw new Error(`Файл "${tooLarge.name}" слишком большой. Максимальный размер фото — 20 МБ.`);
    }
    const formData = new FormData();
    imageFiles.forEach((file) => formData.append('images', file));
    await adminApi.post(`/api/admin/objects/${objectId}/images/bulk`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  };

  const deleteImage = async (objectId: string, imageId: string): Promise<void> => {
    await adminApi.delete(`/api/admin/objects/${objectId}/images/${imageId}`);
  };

  const validate = (): boolean => {
    const errors: Record<string, string> = {};
    if (!form.title.trim()) errors.title = 'Укажите название';
    if (!form.type) errors.type = 'Укажите вид объекта';

    if (form.priceMode === 'hasPrice') {
      if (form.dealType === 'sale') {
        if (form.price === '') errors.price = 'Укажите цену';
        else if (Number(form.price) <= 0 || !Number.isInteger(Number(form.price))) errors.price = 'Цена должна быть целым положительным числом';
      } else {
        if (form.pricePerSqm === '') errors.pricePerSqm = 'Укажите цену за кв.м';
        else if (Number(form.pricePerSqm) <= 0 || !Number.isInteger(Number(form.pricePerSqm))) errors.pricePerSqm = 'Цена за кв.м должна быть целым положительным числом';
        if (form.pricePerSqmMin !== '' && (Number(form.pricePerSqmMin) <= 0 || !Number.isInteger(Number(form.pricePerSqmMin)))) errors.pricePerSqmMin = 'Мин. цена за кв.м должна быть целым положительным числом';
      }
    } else {
      if (!form.priceLabel.trim()) errors.priceLabel = 'Укажите текст (например, "Цена по запросу")';
    }

    if (!form.location.trim()) errors.location = 'Укажите локацию';
    if (form.area !== '' && Number(form.area) <= 0) errors.area = 'Площадь помещения должна быть положительным числом';
    if (form.landArea !== '' && Number(form.landArea) <= 0) errors.landArea = 'Площадь ЗУ должна быть положительным числом';
    if (form.paybackYears !== '' && (Number(form.paybackYears) <= 0 || Number(form.paybackYears) > 100)) errors.paybackYears = 'Окупаемость должна быть числом от 1 до 100';
    if (form.leaseEndYear !== '' && (Number(form.leaseEndYear) < 1900 || Number(form.leaseEndYear) > 2100 || !Number.isInteger(Number(form.leaseEndYear)))) errors.leaseEndYear = 'Год окончания договора должен быть от 1900 до 2100';
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const refreshForm = async (objectId: string): Promise<void> => {
    const { data } = await adminApi.get<ObjectItem>(`/api/admin/objects/${objectId}`);
    const hasPriceLabel = data.priceLabel && data.priceLabel.trim() !== '';
    const hasNumericPrice = data.dealType === 'rent'
      ? (data.pricePerSqm !== null && data.pricePerSqm !== undefined)
      : (data.price !== null && data.price !== undefined);

    setForm({
      title: data.title,
      dealType: data.dealType || 'sale',
      type: data.type,
      price: data.price ? String(data.price) : '',
      priceLabel: data.priceLabel || '',
      pricePerSqm: data.pricePerSqm ? String(data.pricePerSqm) : '',
      pricePerSqmMin: data.pricePerSqmMin ? String(data.pricePerSqmMin) : '',
      priceMode: hasPriceLabel ? 'onRequest' : (hasNumericPrice ? 'hasPrice' : 'hasPrice'),
      location: data.location,
      city: data.city || '',
      area: data.area ? String(data.area) : '',
      landArea: data.landArea ? String(data.landArea) : '',
      cadastreNumber: data.cadastreNumber || '',
      paybackYears: data.paybackYears ? String(data.paybackYears) : '',
      monthlyRent: data.monthlyRent ? String(data.monthlyRent) : '',
      annualRevenue: data.annualRevenue ? String(data.annualRevenue) : '',
      leaseEndYear: data.leaseEndYear ? String(data.leaseEndYear) : '',
      priceIndicator: data.priceIndicator || '',
      isHot: Boolean(data.isHot),
      description: data.description || '',
    });
    setExistingImages((data.images || []).map((img) => ({ id: img.id, url: img.url })));
    setImageFiles([]);
    setImagePreviews([]);
    if (data.moderation) setModerationStatus(data.moderation.status);
    if (data.placement) {
      setPlacementType(data.placement.type);
      setPlacementPrice(data.placement.price ? String(data.placement.price) : '');
      setIsExclusive(data.placement.isExclusive);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);
    setToast(null);

    if (!validate()) {
      setLoading(false);
      return;
    }

    const isOnRequest = form.priceMode === 'onRequest';
    const payload = {
      title: form.title,
      dealType: form.dealType,
      type: form.type,
      price: isOnRequest || form.dealType === 'rent' ? null : (form.price ? Number(form.price) : null),
      priceLabel: isOnRequest ? (form.priceLabel || 'Цена по запросу') : null,
      pricePerSqm: isOnRequest || form.dealType === 'sale' ? null : (form.pricePerSqm ? Number(form.pricePerSqm) : null),
      pricePerSqmMin: isOnRequest || form.dealType === 'sale' ? null : (form.pricePerSqmMin ? Number(form.pricePerSqmMin) : null),
      location: form.location,
      city: form.city || null,
      area: form.area ? Number(form.area) : null,
      landArea: form.landArea ? Number(form.landArea) : null,
      cadastreNumber: form.cadastreNumber || null,
      paybackYears: form.paybackYears ? Number(form.paybackYears) : null,
      monthlyRent: form.monthlyRent ? Number(form.monthlyRent) : null,
      annualRevenue: form.annualRevenue ? Number(form.annualRevenue) : null,
      leaseEndYear: form.leaseEndYear ? Number(form.leaseEndYear) : null,
      priceIndicator: form.priceIndicator || null,
      isHot: form.isHot,
      description: form.description || null,
      image: existingImages[0]?.url || null,
    };

    try {
      let data;
      if (id && id !== 'new') {
        const res = await adminApi.put(`/api/admin/objects/${id}`, payload);
        data = res.data;
        if (imageFiles.length) {
          await uploadImages(data.id);
        }
      } else {
        const res = await adminApi.post('/api/admin/objects', payload);
        data = res.data;
        if (imageFiles.length) {
          await uploadImages(data.id);
        }
      }

      const patches = [
        adminApi.patch(`/api/admin/objects/${data.id}/placement`, {
          type: placementType,
          price: placementPrice || null,
          isExclusive,
        }),
      ];
      if (moderationStatus) {
        patches.push(
          adminApi.patch(`/api/admin/objects/${data.id}/moderation`, {
            status: moderationStatus,
          })
        );
      }
      await Promise.all(patches);

      setSuccess('Сохранено');
      setFieldErrors({});
      window.dispatchEvent(new Event('objects:refresh'));
      setToast({ type: 'success', message: 'Сохранено' });

      await refreshForm(data.id);

      setTimeout(() => {
        navigate('/admin/object');
      }, 1000);
    } catch (err: unknown) {
      const message = getErrorMessage(err, 'Ошибка сохранения');
      setError(message);
      setToast({ type: 'error', message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.page}>
      <Header onBack={() => navigate('/admin/object')} title={id && id !== 'new' ? 'Редактировать объект' : 'Новый объект'} />

      <Toast toast={toast} onClose={() => setToast(null)} />

      <form className={styles.form} onSubmit={handleSubmit}>
        {error && <div className={styles.error} role="status" aria-live="polite">{error}</div>}

        <div className={styles.field}>
          <label className={styles.label} htmlFor="title">Название <span className={styles.required}>*</span></label>
          <input
            id="title"
            className={styles.input}
            placeholder="Например, Офис на Тверской"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            required
            aria-invalid={!!fieldErrors.title}
            aria-describedby={fieldErrors.title ? 'field-error-title' : undefined}
          />
          {fieldErrors.title && <div id="field-error-title" className={styles.fieldError}>{fieldErrors.title}</div>}
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="dealType">Вид сделки <span className={styles.required}>*</span></label>
          <select
            id="dealType"
            className={styles.select}
            value={form.dealType}
            onChange={(e) => setForm({ ...form, dealType: e.target.value as 'sale' | 'rent' })}
          >
            <option value="sale">Продажа</option>
            <option value="rent">Аренда</option>
          </select>
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="type">Вид объекта <span className={styles.required}>*</span></label>
          <select
            id="type"
            className={styles.select}
            value={form.type}
            onChange={(e) => setForm({ ...form, type: e.target.value })}
            aria-invalid={!!fieldErrors.type}
            aria-describedby={fieldErrors.type ? 'field-error-type' : undefined}
          >
            {OBJECT_TYPES.map((type) => (
              <option key={type} value={type}>{type}</option>
            ))}
          </select>
          {fieldErrors.type && <div id="field-error-type" className={styles.fieldError}>{fieldErrors.type}</div>}
        </div>

        {form.dealType === 'sale' ? (
            <div className={styles.priceModeWrapper}>
            <div className={styles.priceModeToggle}>
              <label className={styles.radioLabel}>
                <input
                  type="radio"
                  name="priceMode"
                  value="hasPrice"
                  checked={form.priceMode === 'hasPrice'}
                  onChange={(e) => setForm({ ...form, priceMode: e.target.value as 'hasPrice' | 'onRequest' })}
                />
                <span>Цена известна</span>
              </label>
              <label className={styles.radioLabel}>
                <input
                  type="radio"
                  name="priceMode"
                  value="onRequest"
                  checked={form.priceMode === 'onRequest'}
                  onChange={(e) => setForm({ ...form, priceMode: e.target.value as 'hasPrice' | 'onRequest' })}
                />
                <span>Цена по запросу</span>
              </label>
            </div>

            {form.priceMode === 'hasPrice' && (
              <div className={styles.field}>
                <label className={styles.label} htmlFor="price">Цена, ₽ <span className={styles.required}>*</span></label>
                <input
                  id="price"
                  className={styles.input}
                  type="number"
                  max={2147483647}
                  placeholder="Например, 10000000"
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                  aria-invalid={!!fieldErrors.price}
                  aria-describedby={fieldErrors.price ? 'field-error-price' : undefined}
                />
                {fieldErrors.price && <div id="field-error-price" className={styles.fieldError}>{fieldErrors.price}</div>}
              </div>
            )}

            {form.priceMode === 'onRequest' && (
              <div className={styles.field}>
                <label className={styles.label} htmlFor="priceLabel">Текст для отображения <span className={styles.required}>*</span></label>
                <input
                  id="priceLabel"
                  className={styles.input}
                  type="text"
                  placeholder="Цена по запросу"
                  value={form.priceLabel}
                  onChange={(e) => setForm({ ...form, priceLabel: e.target.value })}
                />
                <p className={styles.hint}>Будет показано вместо цены</p>
              </div>
            )}
          </div>
        ) : (
          <div className={styles.priceModeWrapper}>
            <div className={styles.priceModeToggle}>
              <label className={styles.radioLabel}>
                <input
                  type="radio"
                  name="priceMode"
                  value="hasPrice"
                  checked={form.priceMode === 'hasPrice'}
                  onChange={(e) => setForm({ ...form, priceMode: e.target.value as 'hasPrice' | 'onRequest' })}
                />
                <span>Ставка за кв.м известна</span>
              </label>
              <label className={styles.radioLabel}>
                <input
                  type="radio"
                  name="priceMode"
                  value="onRequest"
                  checked={form.priceMode === 'onRequest'}
                  onChange={(e) => setForm({ ...form, priceMode: e.target.value as 'hasPrice' | 'onRequest' })}
                />
                <span>Цена по запросу</span>
              </label>
            </div>

            {form.priceMode === 'hasPrice' && (
              <>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="pricePerSqm">Цена за кв.м, ₽/м² <span className={styles.required}>*</span></label>
                  <input
                    id="pricePerSqm"
                    className={styles.input}
                    type="number"
                    max={1000000}
                    placeholder="Например, 3500"
                    value={form.pricePerSqm}
                    onChange={(e) => setForm({ ...form, pricePerSqm: e.target.value })}
                    aria-invalid={!!fieldErrors.pricePerSqm}
                    aria-describedby={fieldErrors.pricePerSqm ? 'field-error-pricePerSqm' : undefined}
                  />
                  {fieldErrors.pricePerSqm && <div id="field-error-pricePerSqm" className={styles.fieldError}>{fieldErrors.pricePerSqm}</div>}
                </div>

                <div className={styles.field}>
                  <label className={styles.label} htmlFor="pricePerSqmMin">Мин. цена за кв.м (для диапазона), ₽/м²</label>
                  <input
                    id="pricePerSqmMin"
                    className={styles.input}
                    type="number"
                    max={1000000}
                    placeholder="Например, 1000 (будет 'от 1000 ₽/м²')"
                    value={form.pricePerSqmMin}
                    onChange={(e) => setForm({ ...form, pricePerSqmMin: e.target.value })}
                    aria-invalid={!!fieldErrors.pricePerSqmMin}
                    aria-describedby={fieldErrors.pricePerSqmMin ? 'field-error-pricePerSqmMin' : undefined}
                  />
                  {fieldErrors.pricePerSqmMin && <div id="field-error-pricePerSqmMin" className={styles.fieldError}>{fieldErrors.pricePerSqmMin}</div>}
                </div>
              </>
            )}

            {form.priceMode === 'onRequest' && (
              <div className={styles.field}>
                <label className={styles.label} htmlFor="priceLabel">Текст для отображения <span className={styles.required}>*</span></label>
                <input
                  id="priceLabel"
                  className={styles.input}
                  type="text"
                  placeholder="Цена по запросу"
                  value={form.priceLabel}
                  onChange={(e) => setForm({ ...form, priceLabel: e.target.value })}
                />
                <p className={styles.hint}>Будет показано вместо цены</p>
              </div>
            )}
          </div>
        )}

        <div className={styles.field}>
          <label className={styles.label} htmlFor="location">Локация <span className={styles.required}>*</span></label>
          <input
            id="location"
            className={styles.input}
            placeholder="Москва, ул. Тверская, 10"
            value={form.location}
            onChange={(e) => setForm({ ...form, location: e.target.value })}
            required
            aria-invalid={!!fieldErrors.location}
            aria-describedby={fieldErrors.location ? 'field-error-location' : undefined}
          />
          {fieldErrors.location && <div id="field-error-location" className={styles.fieldError}>{fieldErrors.location}</div>}
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="city">Город</label>
          <select
            id="city"
            className={styles.select}
            value={form.city}
            onChange={(e) => setForm({ ...form, city: e.target.value })}
          >
            <option value="">Не указано</option>
            {CITIES.map((city) => (
              <option key={city} value={city}>{city}</option>
            ))}
          </select>
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="area">Площадь помещения, м²</label>
          <input
            id="area"
            className={styles.input}
            type="number"
            step="0.1"
            min="0"
            placeholder="0"
            value={form.area}
            onChange={(e) => setForm({ ...form, area: e.target.value })}
            aria-invalid={!!fieldErrors.area}
            aria-describedby={fieldErrors.area ? 'field-error-area' : undefined}
          />
          {fieldErrors.area && <div id="field-error-area" className={styles.fieldError}>{fieldErrors.area}</div>}
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="landArea">Площадь ЗУ, м²</label>
          <input
            id="landArea"
            className={styles.input}
            type="number"
            step="0.1"
            min="0"
            placeholder="0"
            value={form.landArea}
            onChange={(e) => setForm({ ...form, landArea: e.target.value })}
            aria-invalid={!!fieldErrors.landArea}
            aria-describedby={fieldErrors.landArea ? 'field-error-landArea' : undefined}
          />
          {fieldErrors.landArea && <div id="field-error-landArea" className={styles.fieldError}>{fieldErrors.landArea}</div>}
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="cadastreNumber">Кадастровый номер</label>
          <input
            id="cadastreNumber"
            className={styles.input}
            type="text"
            placeholder="Например, 77:01:0001001:1234"
            value={form.cadastreNumber}
            onChange={(e) => setForm({ ...form, cadastreNumber: e.target.value })}
          />
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="paybackYears">Окупаемость, лет</label>
          <input
            id="paybackYears"
            className={styles.input}
            type="number"
            step="0.1"
            min="0"
            max="100"
            placeholder="0"
            value={form.paybackYears}
            onChange={(e) => setForm({ ...form, paybackYears: e.target.value })}
            aria-invalid={!!fieldErrors.paybackYears}
            aria-describedby={fieldErrors.paybackYears ? 'field-error-paybackYears' : undefined}
          />
          {fieldErrors.paybackYears && <div id="field-error-paybackYears" className={styles.fieldError}>{fieldErrors.paybackYears}</div>}
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="monthlyRent">Арендный поток /мес, ₽</label>
          <input
            id="monthlyRent"
            className={styles.input}
            type="number"
            placeholder="0"
            value={form.monthlyRent}
            onChange={(e) => setForm({ ...form, monthlyRent: e.target.value })}
          />
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="annualRevenue">Годовая выручка, ₽</label>
          <input
            id="annualRevenue"
            className={styles.input}
            type="number"
            placeholder="0"
            value={form.annualRevenue}
            onChange={(e) => setForm({ ...form, annualRevenue: e.target.value })}
          />
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="leaseEndYear">Окончание договора (год)</label>
          <input
            id="leaseEndYear"
            className={styles.input}
            type="number"
            min="1900"
            max="2100"
            placeholder="Например, 2030"
            value={form.leaseEndYear}
            onChange={(e) => setForm({ ...form, leaseEndYear: e.target.value })}
            aria-invalid={!!fieldErrors.leaseEndYear}
            aria-describedby={fieldErrors.leaseEndYear ? 'field-error-leaseEndYear' : undefined}
          />
          {fieldErrors.leaseEndYear && <div id="field-error-leaseEndYear" className={styles.fieldError}>{fieldErrors.leaseEndYear}</div>}
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="priceIndicator">Индикация цены</label>
          <select
            id="priceIndicator"
            className={styles.select}
            value={form.priceIndicator}
            onChange={(e) => setForm({ ...form, priceIndicator: e.target.value })}
          >
            <option value="">Не указано</option>
            <option value="below_market">Ниже рынка</option>
            <option value="market">По рынку</option>
            <option value="above_market">Выше рынка</option>
          </select>
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="isHot" style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
            <input
              id="isHot"
              type="checkbox"
              checked={form.isHot}
              onChange={(e) => setForm({ ...form, isHot: e.target.checked })}
            />
            Горячий объект
          </label>
          <p className={styles.hint}>Горячие объекты показываются первыми в каталоге.</p>
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="description">Описание</label>
          <textarea
            id="description"
            className={styles.textarea}
            placeholder="Подробное описание объекта"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            rows={4}
          />
        </div>

        <div className={styles.section}>
          <h3 className={styles.sectionTitle}>Размещение</h3>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="placementType">Тип размещения</label>
            <select
              id="placementType"
              className={styles.select}
              value={placementType}
              onChange={(e) => setPlacementType(e.target.value)}
            >
              <option value="standard">Стандартное (бесплатное)</option>
              <option value="paid">Платное (3 000 ₽)</option>
              <option value="exclusive">Эксклюзивное</option>
            </select>
          </div>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="placementPrice">Цена размещения, ₽</label>
            <input
              id="placementPrice"
              className={styles.input}
              type="number"
              placeholder="0"
              value={placementPrice}
              onChange={(e) => setPlacementPrice(e.target.value)}
            />
          </div>
          <label className={styles.checkbox}>
            <input
              type="checkbox"
              checked={isExclusive}
              onChange={(e) => setIsExclusive(e.target.checked)}
            />
            <span>Эксклюзив</span>
          </label>
        </div>

        <div className={styles.section}>
          <h3 className={styles.sectionTitle}>Модерация</h3>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="moderationStatus">Статус</label>
            <select
              id="moderationStatus"
              className={styles.select}
              value={moderationStatus}
              onChange={(e) => setModerationStatus(e.target.value)}
            >
              <option value="pending">На проверке</option>
              <option value="approved">Одобрено</option>
              <option value="rejected">Отклонено</option>
            </select>
          </div>
        </div>

        <div className={styles.field}>
          <label className={styles.label}>Фото объекта</label>
          <input
            className={styles.input}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/jpg"
            multiple
            onChange={handleImageChange}
          />
          <div className={styles.imagePreviewGrid}>
            {existingImages.map((img) => (
              <div key={img.id} className={styles.imagePreviewItem}>
                <img src={img.url} alt={`Существующее фото ${img.id}`} className={styles.previewImg} />
                <button
                  type="button"
                  className={styles.removeImageBtn}
                  onClick={async () => {
                    if (id && id !== 'new') {
                      await deleteImage(id, img.id);
                    }
                    setExistingImages((prev) => prev.filter((i) => i.id !== img.id));
                  }}
                  aria-label="Удалить фото"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
            {imagePreviews.map((url, idx) => (
              <div key={idx} className={styles.imagePreviewItem}>
                <img src={url} alt={`Предпросмотр фото ${idx + 1}`} className={styles.previewImg} />
                <button
                  type="button"
                  className={styles.removeImageBtn}
                  onClick={() => {
                    setImageFiles((prev) => prev.filter((_, i) => i !== idx));
                    setImagePreviews((prev) => prev.filter((_, i) => i !== idx));
                  }}
                  aria-label="Удалить фото"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        </div>

        <button type="submit" className={styles.submitBtn} disabled={loading || !!success}>
          {success ? 'Сохранено' : loading ? 'Сохранение...' : 'Сохранить'}
        </button>
      </form>
    </div>
  );
}
