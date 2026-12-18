export type ObjectPriceFields = {
  dealType?: 'sale' | 'rent' | string | null;
  price?: number | null;
  oldPrice?: number | null;
  priceLabel?: string | null;
  oldPriceLabel?: string | null;
  pricePerSqm?: number | null;
  oldPricePerSqm?: number | null;
  pricePerSqmMin?: number | null;
  oldPricePerSqmMin?: number | null;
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

/**
 * Previous price label stored when the price was changed.
 * Returns null when there is no previous price to show.
 */
export function getObjectOldPriceLabel(object: ObjectPriceFields): string | null {
  if (object.oldPriceLabel && object.oldPriceLabel.trim() !== '') {
    return object.oldPriceLabel;
  }

  if (object.dealType === 'rent') {
    if (object.oldPricePerSqmMin !== null && object.oldPricePerSqmMin !== undefined
      && object.oldPricePerSqm !== null && object.oldPricePerSqm !== undefined) {
      return `от ${object.oldPricePerSqmMin.toLocaleString('ru-RU')} ₽/м²`;
    }
    if (object.oldPricePerSqm !== null && object.oldPricePerSqm !== undefined) {
      return `${object.oldPricePerSqm.toLocaleString('ru-RU')} ₽/м²`;
    }
    return null;
  }

  if (object.oldPrice !== null && object.oldPrice !== undefined) {
    return `${object.oldPrice.toLocaleString('ru-RU')} ₽`;
  }

  return null;
}

export function getDealTypeLabel(dealType?: string | null): string {
  return dealType === 'rent' ? 'Аренда' : 'Продажа';
}

export function getObjectPricePerSqmLabel(
  object: ObjectPriceFields & { area?: number | null }
): string | null {
  if (object.dealType === 'rent') {
    if (object.pricePerSqmMin !== null && object.pricePerSqmMin !== undefined) {
      return `от ${object.pricePerSqmMin.toLocaleString('ru-RU')} ₽/м²`;
    }
    if (object.pricePerSqm !== null && object.pricePerSqm !== undefined) {
      return `${object.pricePerSqm.toLocaleString('ru-RU')} ₽/м²`;
    }
    return null;
  }

  if (object.price !== null && object.price !== undefined
    && object.area !== null && object.area !== undefined && object.area > 0) {
    const perSqm = object.pricePerSqm ?? Math.round(object.price / object.area);
    return `${perSqm.toLocaleString('ru-RU')} ₽/м²`;
  }
  if (object.pricePerSqm !== null && object.pricePerSqm !== undefined) {
    return `${object.pricePerSqm.toLocaleString('ru-RU')} ₽/м²`;
  }
  return null;
}

export function getObjectDiscountPercent(object: ObjectPriceFields): number | null {
  const oldValue = object.dealType === 'rent' ? object.oldPricePerSqm : object.oldPrice;
  const newValue = object.dealType === 'rent' ? object.pricePerSqm : object.price;
  if (oldValue === null || oldValue === undefined || oldValue <= 0
    || newValue === null || newValue === undefined || newValue >= oldValue) {
    return null;
  }
  return Math.round(((oldValue - newValue) / oldValue) * 100);
}
