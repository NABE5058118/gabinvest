import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Smartphone, CheckCircle } from 'lucide-react';
import { api } from '@utils/api';
import { useAuth } from '@context/AuthContext';
import Header from '@components/Header';
import { formatPhone } from '@utils/formatPhone';
import { isTelegramWebApp } from '@utils/telegram';
import styles from '@styles/Auth.module.css';

export default function TelegramAuthPage() {
  const navigate = useNavigate();
  const { login: authLogin } = useAuth();
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [agreed, setAgreed] = useState(false);

  useEffect(() => {
    if (!isTelegramWebApp()) {
      navigate('/login', { replace: true });
      return;
    }

    const tgUser = window.Telegram?.WebApp?.initDataUnsafe?.user;
    if (!tgUser?.id) {
      navigate('/login', { replace: true });
    }
  }, [navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    if (!agreed) {
      setError('Необходимо согласие на обработку персональных данных');
      setLoading(false);
      return;
    }

    try {
      const initData = window.Telegram?.WebApp?.initData;
      if (!initData) {
        throw new Error('initData отсутствует');
      }

      const res = await api.post('/api/auth/telegram', { initData });
      authLogin(res.data.user);

      await api.put('/api/auth/profile', { phone });

      setSuccess(true);
      setTimeout(() => navigate('/', { replace: true }), 800);
    } catch (err: unknown) {
      setError((err as { response?: { data?: { error?: string } } }).response?.data?.error || 'Ошибка');
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className={styles.page}>
        <div className={styles.success}>
          <CheckCircle size={48} strokeWidth={2} color="#16a34a" />
          <h1>Готово</h1>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <Header onBack={() => navigate('/')} title="Телефон" />

      <form className={styles.form} onSubmit={handleSubmit}>
        {error && <div className={styles.error} role="status" aria-live="polite">{error}</div>}

        <div className={styles.field}>
          <label className={styles.label} htmlFor="phone">
            <Smartphone size={16} strokeWidth={2} />
            Номер телефона
          </label>
          <input
            id="phone"
            className={styles.input}
            type="tel"
            placeholder="+7 (999) 123-45-67"
            value={phone}
            onChange={(e) => setPhone(formatPhone(e.target.value))}
            required
            autoFocus
          />
        </div>

        <button type="submit" className={styles.submitBtn} disabled={loading}>
          {loading ? 'Сохраняем...' : 'Сохранить'}
        </button>

        <label className={styles.checkbox} style={{ marginTop: 16, display: 'flex', alignItems: 'flexStart', gap: 8 }}>
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            required
          />
          <span style={{ fontSize: 14, lineHeight: 1.4 }}>
            Я даю согласие на обработку моих персональных данных в соответствии с{' '}
            <a
              href="/privacy-policy"
              onClick={(e) => { e.preventDefault(); navigate('/privacy-policy'); }}
              style={{ color: '#3b82f6', textDecoration: 'underline', cursor: 'pointer' }}
            >
              Политикой конфиденциальности
            </a>
            .
          </span>
        </label>
      </form>
    </div>
  );
}
