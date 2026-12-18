export type DealType = 'sale' | 'rent';
export type DealTypeFilter = '' | DealType;

export const DEAL_TYPE_FILTER_OPTIONS: Array<{ value: DealTypeFilter; label: string }> = [
  { value: '', label: 'Все' },
  { value: 'sale', label: 'Продажа' },
  { value: 'rent', label: 'Аренда' },
];

export interface ObjectType {
  id: string;
  title: string;
  dealType?: DealType;
  type: string;
  price?: number | null;
  oldPrice?: number | null;
  priceLabel?: string | null;
  oldPriceLabel?: string | null;
  pricePerSqm?: number | null;
  oldPricePerSqm?: number | null;
  pricePerSqmMin?: number | null;
  oldPricePerSqmMin?: number | null;
  location: string;
  city?: string;
  area?: number | null;
  landArea?: number | null;
  cadastreNumber?: string | null;
  paybackYears?: number | null;
  image?: string;
  description?: string;
  monthlyRent?: number;
  annualRevenue?: number;
  leaseEndYear?: number | null;
  priceIndicator?: 'below_market' | 'market' | 'above_market';
  isHot?: boolean;
  images?: Array<{ id: string; url: string; sort: number }>;
  offerFileUrl?: string;
  offerFileName?: string;
  offerFileType?: string;
  createdAt: string;
  updatedAt: string;
  commercialOffer?: {
    id: string;
    objectId: string;
    content: unknown;
  };
  moderation?: {
    id: string;
    status: string;
    note?: string;
  };
}

export type CommercialOffer = {
  id: string;
  objectId: string;
  content: unknown;
};

export type LeadPayload = {
  objectId: string;
  name: string;
  phone: string;
  comment?: string;
  purpose?: 'consultation' | 'presentation';
  consent?: boolean;
  clientId?: string;
};

export type Lead = {
  id: string;
  objectId: string;
  name: string;
  phone: string;
  comment?: string;
  purpose?: 'consultation' | 'presentation';
  status: string;
  createdAt: string;
  object?: {
    title: string;
    location: string;
    price: number;
  };
};

export const formatPrice = (price: number) =>
  `${price.toLocaleString('ru-RU')} ₽`;

export const getTelegramUserId = (): string => {
  const tgUser = window.Telegram?.WebApp?.initDataUnsafe?.user;
  if (tgUser?.id) return String(tgUser.id);
  const stored = localStorage.getItem('fallback_user_id');
  if (stored) return stored;
  const newId = 'web-user-' + Date.now();
  localStorage.setItem('fallback_user_id', newId);
  return newId;
};

export const getLeadClientId = (): string => {
  const stored = localStorage.getItem('lead_client_id');
  if (stored) return stored;
  const newId = 'lead-client-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
  localStorage.setItem('lead_client_id', newId);
  return newId;
};
