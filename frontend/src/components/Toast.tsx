import { useEffect, useRef } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import styles from '@styles/Toast.module.css';

export type ToastMessage = {
  type: 'success' | 'error';
  message: string;
};

type ToastProps = {
  toast: ToastMessage | null;
  onClose: () => void;
  duration?: number;
};

export default function Toast({ toast, onClose, duration = 3000 }: ToastProps) {
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => onCloseRef.current(), duration);
    return () => window.clearTimeout(timer);
  }, [toast, duration]);

  if (!toast) return null;

  const isSuccess = toast.type === 'success';

  return (
    <div
      className={isSuccess ? styles.success : styles.error}
      role="status"
      aria-live="polite"
    >
      {isSuccess ? (
        <CheckCircle2 size={18} strokeWidth={2} className={styles.icon} aria-hidden="true" />
      ) : (
        <AlertCircle size={18} strokeWidth={2} className={styles.icon} aria-hidden="true" />
      )}
      <span className={styles.message}>{toast.message}</span>
      <button
        type="button"
        className={styles.closeBtn}
        onClick={onClose}
        aria-label="Закрыть уведомление"
      >
        <X size={16} strokeWidth={2} />
      </button>
    </div>
  );
}
