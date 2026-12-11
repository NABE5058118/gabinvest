import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Upload } from 'lucide-react';
import { adminApi, getErrorMessage } from '@utils/adminApi';
import { normalizeOfferFileName } from '@utils/filename';
import Header from '@components/Header';
import styles from '@styles/AdminOfferUpload.module.css';

type ObjectItem = {
  id: string;
  title: string;
  offerFileUrl?: string;
  offerFileName?: string;
};

export default function AdminOfferUpload() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [object, setObject] = useState<ObjectItem | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    adminApi.get(`/api/admin/objects/${id}`)
      .then((r) => r.data)
      .then(setObject)
      .catch((err: unknown) => setError(getErrorMessage(err, 'Ошибка загрузки')));
  }, [id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !id) return;

    const maxBytes = 100 * 1024 * 1024;
    if (file.size > maxBytes) {
      setError('Файл слишком большой. Максимальный размер — 100 МБ.');
      return;
    }

    setLoading(true);
    setError(null);

    const formData = new FormData();
    formData.append('offer', file);

    try {
      const { data } = await adminApi.post(`/api/admin/objects/${id}/offer`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      window.dispatchEvent(new Event('objects:refresh'));
      navigate(`/admin/objects/${data.id}`);
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Ошибка загрузки файла'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className={styles.page}>
      <Header onBack={() => navigate('/admin/object')} title="Загрузить презентацию" />

      <div className={styles.form}>
        {object && (
          <div>
            <strong>{object.title}</strong>
            {object.offerFileName && (
              <div className={styles.currentFile}>
                Текущий файл: {normalizeOfferFileName(object.offerFileName)}
              </div>
            )}
          </div>
        )}

        <form className={styles.dropform} onSubmit={handleSubmit}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="offer-file">Файл PDF или PPTX</label>
            <label className={styles.dropzone}>
              <input
                id="offer-file"
                type="file"
                accept=".pdf,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                className={styles.fileInput}
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
              {file ? (
                <div>
                  <Upload size={32} strokeWidth={2} style={{ marginBottom: 8 }} />
                  <div>{file.name}</div>
                </div>
              ) : (
                <div>
                  <Upload size={32} strokeWidth={2} style={{ marginBottom: 8 }} />
                  <div>Нажмите, чтобы выбрать файл</div>
                  <div style={{ fontSize: 12, color: '#999' }}>PDF или PPTX, до 100 МБ</div>
                </div>
              )}
            </label>
          </div>

          {error && <div className={styles.error} role="status" aria-live="polite">{error}</div>}

          <button
            type="submit"
            className={styles.submitBtn}
            disabled={!file || loading}
          >
            {loading ? 'Загрузка...' : 'Сохранить файл'}
          </button>
        </form>
      </div>
    </main>
  );
}
