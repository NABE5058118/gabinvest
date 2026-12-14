import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { MapPin } from 'lucide-react';
import { ObjectType } from '@utils/types';
import { api, getErrorMessage } from '@utils/api';
import { getLeadClientId } from '@utils/types';
import { useAuth } from '@context/AuthContext';
import { formatPhone } from '@utils/formatPhone';
import Header from '@components/Header';
import ErrorState from '@components/ErrorState';
import styles from '@styles/LeadFormPage.module.css';
import offerStyles from '@styles/OfferPage.module.css';

export default function OfferPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const phoneCursorRef = useRef<number | null>(null);
  const [object, setObject] = useState<ObjectType | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '',
    phone: '+7',
    comment: '',
  });
  const [agreed, setAgreed] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Sync form defaults when the authenticated profile loads.
      setForm((prev) => ({
        ...prev,
        name: fullName || prev.name,
        phone: user.phone ? formatPhone(user.phone) : prev.phone,
      }));
    }
  }, [user]);

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const cursorPosition = input.selectionStart || 0;
    const digitsBeforeCursor = input.value.slice(0, cursorPosition).replace(/\D/g, '').length;

    const formatted = formatPhone(e.target.value);
    setForm((prev) => ({ ...prev, phone: formatted }));

    let digitsSeen = 0;
    let nextPosition = formatted.length;
    for (let i = 0; i < formatted.length; i++) {
      if (/\d/.test(formatted[i])) {
        digitsSeen++;
        if (digitsSeen === digitsBeforeCursor) {
          nextPosition = i + 1;
          break;
        }
      }
    }

    nextPosition = Math.min(nextPosition, formatted.length);
    phoneCursorRef.current = nextPosition;
  };

  useEffect(() => {
    if (phoneCursorRef.current !== null && phoneInputRef.current) {
      phoneInputRef.current.setSelectionRange(phoneCursorRef.current, phoneCursorRef.current);
      phoneCursorRef.current = null;
    }
  }, [form.phone]);

  const fetchObject = async () => {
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
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- The request updates loading state and object data.
    fetchObject();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (loading) {
    return (
      <div className={offerStyles.page}>
        <div className={offerStyles.error}>Загрузка...</div>
      </div>
    );
  }

  if (error || !object) {
    return (
      <div className={offerStyles.page}>
        <Header onBack={() => navigate(`/objects/${id}`)} title="Запросить презентацию" />
        <ErrorState title="Не удалось загрузить объект" description={error || undefined} onRetry={fetchObject} />
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agreed || !id) return;

    setSubmitError(null);

    const phoneDigits = form.phone.replace(/\D/g, '');
    if (phoneDigits.length < 11 || !/^[78]/.test(phoneDigits)) {
      setSubmitError('Введите полный номер телефона');
      return;
    }

    try {
      const response = await api.post('/api/leads', {
        objectId: id,
        name: form.name,
        phone: form.phone,
        comment: form.comment,
        purpose: 'presentation',
        consent: agreed,
        clientId: getLeadClientId(),
      });
      if (response.data?.guestToken) localStorage.setItem('lead_client_id', response.data.guestToken);
      setSubmitted(true);
      setTimeout(() => navigate('/lead-success'), 800);
    } catch (err: unknown) {
      setSubmitError(getErrorMessage(err, 'Не удалось отправить запрос. Попробуйте ещё раз.'));
    }
  };

  return (
    <main className={styles.page}>
      <Header onBack={() => navigate(`/objects/${id}`)} title="Запросить презентацию">
        {object && <div className={styles.objectTitle}>{object.title}</div>}
      </Header>

      <form className={styles.form} onSubmit={handleSubmit}>
        <div className={offerStyles.objectHeader}>
          <div className={offerStyles.objectTitle}>{object.title}</div>
          <div className={offerStyles.objectLocation}>
            <MapPin size={14} strokeWidth={2} />
            {object.location}
          </div>
        </div>

        <p className={styles.subtitle} style={{ marginBottom: 16 }}>
          Оставьте контакты — менеджер отправит презентацию по объекту.
        </p>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="name">Ваше имя</label>
          <input
            id="name"
            className={styles.input}
            type="text"
            placeholder="Иван Иванов"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            required
          />
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="presentation-phone">Телефон</label>
          <input
            id="presentation-phone"
            ref={phoneInputRef}
            className={styles.input}
            type="tel"
            placeholder="+7 (___) ___-__-__"
            value={form.phone}
            onChange={handlePhoneChange}
            required
          />
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="comment">Комментарий (необязательно)</label>
          <textarea
            id="comment"
            className={styles.textarea}
            placeholder="Удобный способ связи, вопросы по объекту"
            value={form.comment}
            onChange={(e) => setForm({ ...form, comment: e.target.value })}
            rows={4}
          />
        </div>

        <label className={styles.checkbox}>
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            required
          />
          <span>Согласен на обработку персональных данных</span>
        </label>

        {submitError && <div className={styles.error} role="status" aria-live="polite">{submitError}</div>}
        {submitted && <div className={styles.success} role="status" aria-live="polite">Запрос отправлен!</div>}

        <button
          type="submit"
          className={styles.submitBtn}
          disabled={!agreed || submitted}
        >
          {submitted ? 'Отправлено' : 'Запросить презентацию'}
        </button>

        <button
          type="button"
          className={styles.cancelBtn}
          onClick={() => navigate(`/objects/${id}`)}
        >
          Отмена
        </button>
      </form>
    </main>
  );
}
