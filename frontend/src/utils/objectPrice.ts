export type ObjectPriceFields = {
  dealType?: 'sale' | 'rent' | string | null;
  price?: number | null;
  priceLabel?: string | null;
  pricePerSqm?: number | null;
  pricePerSqmMin?: number | null;
};

/**
 * Mirrors the price formatting used by the public catalog.
 * Rent objects show a per-square-meter rate, sale objects show a total price.
 */
export function getObjectPriceLabel(object: ObjectPriceFields): string {
  if (object.priceLabel && object.priceLabel.trim() !== '') {
    return object.priceLabel;
  }

  if (object.dealType === 'rent') {
    if (object.pricePerSqmMin !== null && object.pricePerSqmMin !== undefined
      && object.pricePerSqm !== null && object.pricePerSqm !== undefined) {
      return `от ${object.pricePerSqmMin.toLocaleString('ru-RU')} ₽/м²`;
    }
    if (object.pricePerSqm !== null && object.pricePerSqm !== undefined) {
      return `${object.pricePerSqm.toLocaleString('ru-RU')} ₽/м²`;
    }
    return 'Цена по запросу';
  }

  if (object.price !== null && object.price !== undefined) {
    return `${object.price.toLocaleString('ru-RU')} ₽`;
  }

  return 'Цена по запросу';
}

export function getDealTypeLabel(dealType?: string | null): string {
  return dealType === 'rent' ? 'Аренда' : 'Продажа';
}
