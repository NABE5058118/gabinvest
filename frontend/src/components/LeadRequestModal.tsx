import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, MapPin, CheckCircle2, MessageCircle } from 'lucide-react';
import { api, getErrorMessage } from '@utils/api';
import { getLeadClientId } from '@utils/types';
import { useAuth } from '@context/AuthContext';
import { formatPhone } from '@utils/formatPhone';
import styles from '@styles/LeadRequestModal.module.css';

export type LeadRequestMode = 'consultation' | 'presentation' | 'manager';

type LeadRequestModalProps = {
  mode: LeadRequestMode;
  object: {
    id: string;
    title: string;
    location?: string | null;
  };
  onClose: () => void;
};

const MODE_CONFIG: Record<
  LeadRequestMode,
  {
    title: string;
    subtitle: string;
    submitLabel: string;
    purpose: 'consultation' | 'presentation';
    successTitle: string;
    successText: string;
  }
> = {
  consultation: {
    title: 'Оставить заявку',
    subtitle: 'Оставьте контакты — менеджер свяжется с вами и ответит на вопросы по объекту.',
    submitLabel: 'Отправить заявку',
    purpose: 'consultation',
    successTitle: 'Заявка отправлена',
    successText: 'Менеджер свяжется с вами в ближайшее время.',
  },
  presentation: {
    title: 'Запросить презентацию',
    subtitle: 'Оставьте контакты — менеджер отправит презентацию по объекту.',
    submitLabel: 'Запросить презентацию',
    purpose: 'presentation',
    successTitle: 'Запрос отправлен',
    successText: 'Менеджер отправит презентацию по объекту в ближайшее время.',
  },
  manager: {
    title: 'Связаться с менеджером',
    subtitle: 'Оставьте контакты — менеджер свяжется с вами по этому объекту.',
    submitLabel: 'Связаться с менеджером',
    purpose: 'consultation',
    successTitle: 'Заявка отправлена',
    successText: 'Менеджер свяжется с вами в ближайшее время.',
  },
};

export default function LeadRequestModal({ mode, object, onClose }: LeadRequestModalProps) {
  const { user } = useAuth();
  const config = MODE_CONFIG[mode];
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const phoneCursorRef = useRef<number | null>(null);
  const [form, setForm] = useState({
    name: '',
    phone: '+7',
    comment: '',
  });
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Prefill the form from the authenticated profile.
    setForm((prev) => ({
      ...prev,
      name: prev.name || fullName,
      phone: user.phone && prev.phone === '+7' ? formatPhone(user.phone) : prev.phone,
    }));
  }, [user]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose, submitting]);

  useEffect(() => {
    if (phoneCursorRef.current !== null && phoneInputRef.current) {
      phoneInputRef.current.setSelectionRange(phoneCursorRef.current, phoneCursorRef.current);
      phoneCursorRef.current = null;
    }
  }, [form.phone]);

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const cursorPosition = input.selectionStart || 0;
    const digitsBeforeCursor = input.value.slice(0, cursorPosition).replace(/\D/g, '').length;
    const formatted = formatPhone(input.value);
    setForm((prev) => ({ ...prev, phone: formatted }));

    let digitsSeen = 0;
    let nextPosition = formatted.length;
    for (let i = 0; i < formatted.length; i += 1) {
      if (/\d/.test(formatted[i])) {
        digitsSeen += 1;
        if (digitsSeen === digitsBeforeCursor) {
          nextPosition = i + 1;
          break;
        }
      }
    }
    phoneCursorRef.current = Math.min(nextPosition, formatted.length);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agreed || submitting) return;

    setSubmitError(null);

    const phoneDigits = form.phone.replace(/\D/g, '');
    if (phoneDigits.length < 11 || !/^[78]/.test(phoneDigits)) {
      setSubmitError('Введите полный номер телефона');
      return;
    }

    setSubmitting(true);
    try {
      const response = await api.post('/api/leads', {
        objectId: object.id,
        name: form.name,
        phone: form.phone,
        comment: form.comment,
        purpose: config.purpose,
        consent: agreed,
        clientId: getLeadClientId(),
      });
      if (response.data?.guestToken) {
        localStorage.setItem('lead_client_id', response.data.guestToken);
      }
      setSubmitted(true);
    } catch (err: unknown) {
      setSubmitError(getErrorMessage(err, 'Не удалось отправить заявку. Попробуйте ещё раз.'));
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      className={styles.overlay}
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="lead-request-title"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className={styles.closeBtn}
          onClick={onClose}
          aria-label="Закрыть"
          disabled={submitting}
        >
          <X size={20} strokeWidth={2} />
        </button>

        {submitted ? (
          <div className={styles.successState}>
            <div className={styles.successIcon}>
              <CheckCircle2 size={36} strokeWidth={2} />
            </div>
            <h2 id="lead-request-title" className={styles.title}>
              {config.successTitle}
            </h2>
            <p className={styles.subtitle}>{config.successText}</p>
            <button type="button" className={styles.submitBtn} onClick={onClose}>
              Готово
            </button>
          </div>
        ) : (
          <>
            <div className={styles.header}>
              <h2 id="lead-request-title" className={styles.title}>
                {config.title}
              </h2>
              <p className={styles.subtitle}>{config.subtitle}</p>
              <div className={styles.objectSummary}>
                <span className={styles.objectTitle}>{object.title}</span>
                {object.location && (
                  <span className={styles.objectLocation}>
                    <MapPin size={13} strokeWidth={2} />
                    {object.location}
                  </span>
                )}
              </div>
            </div>

            <form className={styles.form} onSubmit={handleSubmit}>
              <div className={styles.field}>
                <label className={styles.label} htmlFor="lead-request-name">
                  Ваше имя
                </label>
                <input
                  id="lead-request-name"
                  className={styles.input}
                  type="text"
                  placeholder="Иван Иванов"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  autoFocus
                  required
                />
              </div>

              <div className={styles.field}>
                <label className={styles.label} htmlFor="lead-request-phone">
                  Телефон
                </label>
                <input
                  id="lead-request-phone"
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
                <label className={styles.label} htmlFor="lead-request-comment">
                  Комментарий {mode === 'presentation' ? '(необязательно)' : 'к заявке'}
                </label>
                <textarea
                  id="lead-request-comment"
                  className={styles.textarea}
                  placeholder={
                    mode === 'presentation'
                      ? 'Удобный способ связи, вопросы по объекту'
                      : 'Интересует дополнительная информация'
                  }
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

              {submitError && (
                <div className={styles.error} role="status" aria-live="polite">
                  {submitError}
                </div>
              )}

              <button
                type="submit"
                className={styles.submitBtn}
                disabled={!agreed || submitting}
              >
                {submitting ? 'Отправка...' : config.submitLabel}
              </button>

              {mode === 'manager' && (
                <p className={styles.managerHint}>
                  <MessageCircle size={14} strokeWidth={2} />
                  Менеджер получит ваше обращение и свяжется с вами.
                </p>
              )}
            </form>
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
