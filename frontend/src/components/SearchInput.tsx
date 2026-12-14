import { Search, X } from 'lucide-react';
import styles from '@styles/SearchInput.module.css';

type SearchInputProps = {
  value: string;
  onChange: (value: string) => void;
  onClear?: () => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
};

export default function SearchInput({
  value,
  onChange,
  onClear,
  placeholder = 'Поиск',
  ariaLabel,
  className,
}: SearchInputProps) {
  const handleClear = () => {
    if (onClear) onClear();
    else onChange('');
  };

  return (
    <div className={[styles.root, className].filter(Boolean).join(' ')}>
      <Search size={18} strokeWidth={2} className={styles.icon} aria-hidden="true" />
      <input
        type="search"
        className={styles.input}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel || placeholder}
      />
      {value && (
        <button
          type="button"
          className={styles.clearBtn}
          onClick={handleClear}
          aria-label="Очистить поиск"
        >
          <X size={16} strokeWidth={2} />
        </button>
      )}
    </div>
  );
}
