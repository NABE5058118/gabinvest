import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@context/AuthContext';
import { api, getErrorMessage } from '@utils/api';
import Header from '@components/Header';
import { formatPhone } from '@utils/formatPhone';
import styles from '@styles/ProfileEditPage.module.css';

export default function ProfileEditPage() {
  const navigate = useNavigate();
  const { user, updateUser, refreshUser } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
  });

  useEffect(() => {
    if (user) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setForm({
        firstName: user.firstName || '',
        lastName: user.lastName || '',
        email: user.email || '',
        phone: user.phone ? formatPhone(user.phone) : '',
      });
    }
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.firstName.trim()) {
      setError('Имя обязательно');
      return;
    }

    setLoading(true);
    setError(null);
    setToast(null);

    try {
      const phoneValue = form.phone.trim();
      const isEmptyPhone =
        !phoneValue ||
        phoneValue === '+7' ||
        phoneValue === '+7 (' ||
        phoneValue === '+7 ()' ||
        phoneValue === '+7 () ';

      if (!isEmptyPhone) {
        const digits = phoneValue.replace(/\D/g, '');
        if (digits.length < 11 || !/^[78]/.test(digits)) {
          setToast({ type: 'error', message: 'Введите полный номер телефона' });
          setLoading(false);
          return;
        }
      }

      const res = await api.put('/api/auth/profile', {
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim() || undefined,
        email: form.email.trim() || null,
        phone: isEmptyPhone ? null : phoneValue,
      });
      updateUser(res.data);
      await refreshUser();
      setToast({ type: 'success', message: 'Профиль обновлён' });
      setTimeout(() => navigate('/profile'), 1000);
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Не удалось обновить профиль'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className={styles.page}>
      <Header onBack={() => navigate('/profile')} title="Редактирование профиля" />

      <div className={styles.content}>
        {error && <div className={styles.error} role="status" aria-live="polite">{error}</div>}
        {toast && (
          <div className={toast.type === 'success' ? styles.toastSuccess : styles.toastError} role="status" aria-live="polite">
            {toast.message}
          </div>
        )}

        <form className={styles.form} onSubmit={handleSubmit}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="firstName">Имя</label>
            <input
              id="firstName"
              className={styles.input}
              type="text"
              value={form.firstName}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
              placeholder="Имя"
              required
            />
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="lastName">Фамилия</label>
            <input
              id="lastName"
              className={styles.input}
              type="text"
              value={form.lastName}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })}
              placeholder="Фамилия"
            />
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="email">Email</label>
            <input
              id="email"
              className={styles.input}
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="email@example.com"
            />
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="phone">Телефон</label>
            <input
              id="phone"
              className={styles.input}
              type="tel"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: formatPhone(e.target.value) })}
              placeholder="+7 (999) 999-99-99"
            />
          </div>

          <button
            type="submit"
            className={styles.submitBtn}
            disabled={loading}
          >
            {loading ? 'Сохранение...' : 'Сохранить'}
          </button>
        </form>
      </div>
    </main>
  );
}
