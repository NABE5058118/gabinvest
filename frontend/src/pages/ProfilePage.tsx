import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User,
  ChevronRight,
  LogOut,
  FileText,
  Smartphone,
  Trash2,
  Pencil,
  Mail,
  Phone,
  Heart,
  Building2,
  CheckCircle2,
  AlertTriangle,
  X,
} from 'lucide-react';
import { api, getErrorMessage } from '@utils/api';
import { useAuth } from '@context/AuthContext';
import { useFavorites } from '@context/FavoritesContext';
import { getLeadClientId } from '@utils/types';
import { formatPhone } from '@utils/formatPhone';
import type { Lead } from '@utils/types';
import Header from '@components/Header';
import styles from '@styles/ProfilePage.module.css';

function getInitials(firstName?: string, lastName?: string, fallback?: string): string {
  const fromName = [firstName, lastName]
    .filter(Boolean)
    .map((part) => part!.trim()[0])
    .filter(Boolean)
    .join('')
    .toUpperCase();
  if (fromName) return fromName.slice(0, 2);
  const source = fallback?.trim();
  return source ? source[0].toUpperCase() : 'П';
}

function formatRegistrationDate(value?: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
}

export default function ProfilePage() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { favoriteIds } = useFavorites();
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteConfirmed, setDeleteConfirmed] = useState(false);
  const [leadsCount, setLeadsCount] = useState<number | null>(null);
  const [latestLead, setLatestLead] = useState<Lead | null>(null);

  const displayName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Пользователь';
  const hasName = Boolean(user?.firstName || user?.lastName);
  const displayUsername = user?.username ? `@${user.username}` : '';
  const initials = getInitials(user?.firstName, user?.lastName, user?.email || user?.username);
  const registrationDate = formatRegistrationDate(user?.createdAt);
  const isTelegramLinked = Boolean(user?.telegramId);
  const formattedPhone = user?.phone ? formatPhone(user.phone) : null;

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    const loadLeads = async () => {
      try {
        const clientId = getLeadClientId();
        const all: Lead[] = [];
        for (let page = 1; page <= 100; page += 1) {
          const { data } = await api.get<Lead[]>('/api/leads/my', {
            params: { page, limit: 50 },
            headers: { 'x-client-id': clientId },
          });
          if (!Array.isArray(data)) break;
          all.push(...data);
          if (data.length < 50) break;
        }
        if (!cancelled) {
          setLeadsCount(all.length);
          setLatestLead(all[0] || null);
        }
      } catch {
        // Счётчик заявок не критичен для страницы профиля.
        if (!cancelled) setLeadsCount(null);
      }
    };

    void loadLeads();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const closeDeleteModal = useCallback(() => {
    if (deleteLoading) return;
    setDeleteModalOpen(false);
    setDeleteError(null);
    setDeleteConfirmed(false);
  }, [deleteLoading]);

  useEffect(() => {
    if (!deleteModalOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeDeleteModal();
    };
    window.addEventListener('keydown', handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [deleteModalOpen, closeDeleteModal]);

  const openDeleteModal = () => {
    setDeleteError(null);
    setDeleteConfirmed(false);
    setDeleteModalOpen(true);
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteError(null);
    setDeleteLoading(true);

    try {
      await api.delete('/api/auth/delete-account');
      logout();
      localStorage.removeItem('lead_client_id');
      setDeleteModalOpen(false);
      navigate('/');
    } catch (err: unknown) {
      setDeleteError(getErrorMessage(err, 'Не удалось удалить аккаунт. Попробуйте ещё раз.'));
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <div className={styles.page}>
      <Header title="Профиль" />

      <div className={styles.content}>
        <section className={styles.profileCard} aria-label="Данные профиля">
          <div className={styles.profileTop}>
            <div className={styles.avatar} aria-hidden="true">
              {initials}
            </div>
            <div className={styles.profileInfo}>
              <div className={styles.profileName}>{displayName}</div>
              {displayUsername && <div className={styles.profileUsername}>{displayUsername}</div>}
              {!hasName && (
                <button
                  type="button"
                  className={styles.nameHint}
                  onClick={() => navigate('/profile/edit')}
                >
                  Укажите имя, чтобы менеджер знал, как к вам обращаться
                </button>
              )}
              {registrationDate && (
                <div className={styles.memberSince}>Дата регистрации: {registrationDate}</div>
              )}
            </div>
            <button
              type="button"
              className={styles.editBtn}
              onClick={() => navigate('/profile/edit')}
            >
              <Pencil size={16} strokeWidth={2} />
              <span>Редактировать</span>
            </button>
          </div>

          <div className={styles.contacts}>
            <div className={styles.contactRow}>
              <Mail size={16} strokeWidth={2} />
              {user?.email ? (
                <span className={styles.contactValue}>{user.email}</span>
              ) : (
                <button
                  type="button"
                  className={styles.contactMissing}
                  onClick={() => navigate('/profile/edit')}
                >
                  Добавить email
                </button>
              )}
            </div>
            <div className={styles.contactRow}>
              <Phone size={16} strokeWidth={2} />
              {formattedPhone ? (
                <span className={styles.contactValue}>{formattedPhone}</span>
              ) : (
                <button
                  type="button"
                  className={styles.contactMissing}
                  onClick={() => navigate('/profile/edit')}
                >
                  Добавить номер телефона
                </button>
              )}
            </div>
          </div>

          <div className={styles.badges}>
            <span className={`${styles.badge} ${isTelegramLinked ? styles.badgeSuccess : styles.badgeMuted}`}>
              {isTelegramLinked ? (
                <>
                  <CheckCircle2 size={14} strokeWidth={2} /> Telegram привязан
                </>
              ) : (
                <>
                  <Smartphone size={14} strokeWidth={2} /> Telegram не привязан
                </>
              )}
            </span>
            {formattedPhone && (
              <span className={`${styles.badge} ${styles.badgeMuted}`}>
                <Phone size={14} strokeWidth={2} /> Контакт подтверждён
              </span>
            )}
          </div>
        </section>

        {latestLead && (
          <button
            type="button"
            className={styles.latestLead}
            onClick={() => navigate('/profile/leads')}
          >
            <span className={styles.latestLeadLabel}>Последняя заявка</span>
            <span className={styles.latestLeadTitle}>
              {latestLead.object?.title || `Объект ${latestLead.objectId}`}
            </span>
            <span className={styles.latestLeadMeta}>
              {new Date(latestLead.createdAt).toLocaleDateString('ru-RU', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </span>
            <ChevronRight size={18} strokeWidth={2} className={styles.latestLeadArrow} />
          </button>
        )}

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Аккаунт</h2>
          <div className={styles.menu}>
            <button className={styles.menuItem} onClick={() => navigate('/profile/edit')}>
              <span className={styles.menuItemLeft}>
                <span className={styles.menuIcon}><User size={18} strokeWidth={2} /></span>
                <span className={styles.menuText}>
                  <span>Редактировать личные данные</span>
                </span>
              </span>
              <ChevronRight size={18} strokeWidth={2} className={styles.menuItemRight} />
            </button>
            <button className={styles.menuItem} onClick={() => navigate('/profile/leads')}>
              <span className={styles.menuItemLeft}>
                <span className={styles.menuIcon}><FileText size={18} strokeWidth={2} /></span>
                <span className={styles.menuText}>
                  <span>Мои заявки</span>
                  <span className={styles.menuHint}>
                    {leadsCount === null ? 'История обращений' : `Всего обращений: ${leadsCount}`}
                  </span>
                </span>
              </span>
              <ChevronRight size={18} strokeWidth={2} className={styles.menuItemRight} />
            </button>
            <button className={styles.menuItem} onClick={() => navigate('/profile/link-telegram')}>
              <span className={styles.menuItemLeft}>
                <span className={styles.menuIcon}><Smartphone size={18} strokeWidth={2} /></span>
                <span className={styles.menuText}>
                  <span>Telegram</span>
                  <span className={styles.menuHint}>
                    {isTelegramLinked ? 'Аккаунт привязан' : 'Получайте уведомления в Telegram'}
                  </span>
                </span>
              </span>
              <span className={`${styles.statusPill} ${isTelegramLinked ? styles.statusPillSuccess : ''}`}>
                {isTelegramLinked ? 'Привязан' : 'Привязать'}
              </span>
            </button>
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Быстрые разделы</h2>
          <div className={styles.menu}>
            <button className={styles.menuItem} onClick={() => navigate('/favorites')}>
              <span className={styles.menuItemLeft}>
                <span className={styles.menuIcon}><Heart size={18} strokeWidth={2} /></span>
                <span className={styles.menuText}>
                  <span>Избранное</span>
                  <span className={styles.menuHint}>Сохранённые объекты</span>
                </span>
              </span>
              <span className={styles.menuBadge}>{favoriteIds.size}</span>
              <ChevronRight size={18} strokeWidth={2} className={styles.menuItemRight} />
            </button>
            <button className={styles.menuItem} onClick={() => navigate('/')}>
              <span className={styles.menuItemLeft}>
                <span className={styles.menuIcon}><Building2 size={18} strokeWidth={2} /></span>
                <span className={styles.menuText}>
                  <span>Каталог объектов</span>
                  <span className={styles.menuHint}>Перейти к подборке</span>
                </span>
              </span>
              <ChevronRight size={18} strokeWidth={2} className={styles.menuItemRight} />
            </button>
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Сессия и безопасность</h2>
          <div className={styles.menu}>
            <button className={styles.menuItem} onClick={handleLogout}>
              <span className={styles.menuItemLeft}>
                <span className={styles.menuIcon}><LogOut size={18} strokeWidth={2} /></span>
                <span className={styles.menuText}>
                  <span>Выйти из аккаунта</span>
                  <span className={styles.menuHint}>Понадобится снова войти</span>
                </span>
              </span>
              <ChevronRight size={18} strokeWidth={2} className={styles.menuItemRight} />
            </button>
            <button className={`${styles.menuItem} ${styles.dangerItem}`} onClick={openDeleteModal}>
              <span className={styles.menuItemLeft}>
                <span className={`${styles.menuIcon} ${styles.menuIconDanger}`}>
                  <Trash2 size={18} strokeWidth={2} />
                </span>
                <span className={styles.menuText}>
                  <span>Удалить аккаунт</span>
                  <span className={styles.menuHint}>Без возможности восстановления</span>
                </span>
              </span>
              <ChevronRight size={18} strokeWidth={2} className={styles.menuItemRight} />
            </button>
          </div>
        </section>
      </div>

      {deleteModalOpen && (
        <div className={styles.deleteModalOverlay} onClick={closeDeleteModal}>
          <div
            className={styles.deleteModal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-account-title"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className={styles.deleteModalClose}
              onClick={closeDeleteModal}
              aria-label="Закрыть"
              disabled={deleteLoading}
            >
              <X size={20} strokeWidth={2} />
            </button>
            <div className={styles.deleteModalIcon}>
              <AlertTriangle size={24} strokeWidth={2} />
            </div>
            <h2 id="delete-account-title">Удалить аккаунт</h2>
            <p>
              После удаления все ваши персональные данные, заявки, история просмотров и привязанные
              данные будут безвозвратно удалены. Восстановить аккаунт будет невозможно.
            </p>

            {deleteError && <div className={styles.deleteError}>{deleteError}</div>}

            <form className={styles.deleteForm} onSubmit={handleDeleteAccount}>
              <label className={styles.deleteCheckbox}>
                <input
                  type="checkbox"
                  checked={deleteConfirmed}
                  onChange={(e) => setDeleteConfirmed(e.target.checked)}
                  required
                />
                <span>
                  Я понимаю, что удаление необратимо и все мои данные будут удалены без возможности
                  восстановления
                </span>
              </label>

              <button
                type="submit"
                className={styles.deleteSubmitBtn}
                disabled={deleteLoading || !deleteConfirmed}
              >
                {deleteLoading ? 'Удаление...' : 'Удалить аккаунт'}
              </button>

              <button
                type="button"
                className={styles.deleteCancelBtn}
                onClick={closeDeleteModal}
                disabled={deleteLoading}
              >
                Отмена
              </button>
            </form>
          </div>
        </div>
      )}

      <div className={styles.legalFooter}>
        <a
          href="/privacy-policy"
          onClick={(e) => { e.preventDefault(); navigate('/privacy-policy'); }}
          className={styles.legalLink}
        >
          Политика конфиденциальности
        </a>
        <span className={styles.legalSeparator}>|</span>
        <a
          href="/terms-of-use"
          onClick={(e) => { e.preventDefault(); navigate('/terms-of-use'); }}
          className={styles.legalLink}
        >
          Условия использования
        </a>
      </div>
    </div>
  );
}
