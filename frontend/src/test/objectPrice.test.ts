import { describe, it, expect } from 'vitest';
import {
  getDealTypeLabel,
  getObjectDiscountPercent,
  getObjectOldPriceLabel,
  getObjectPriceLabel,
  getObjectPricePerSqmLabel,
} from '../utils/objectPrice';

const ruNumber = (value: number) => value.toLocaleString('ru-RU');

describe('getObjectPriceLabel', () => {
  it('prefers an explicit price label', () => {
    expect(
      getObjectPriceLabel({
        dealType: 'rent',
        priceLabel: 'Договорная',
        pricePerSqm: 1200,
      })
    ).toBe('Договорная');
  });

  it('formats a rent price range per square meter', () => {
    expect(
      getObjectPriceLabel({
        dealType: 'rent',
        pricePerSqmMin: 1000,
        pricePerSqm: 1500,
      })
    ).toBe(`от ${ruNumber(1000)} ₽/м²`);
  });

  it('formats a single rent price per square meter', () => {
    expect(
      getObjectPriceLabel({
        dealType: 'rent',
        pricePerSqm: 1250,
      })
    ).toBe(`${ruNumber(1250)} ₽/м²`);
  });

  it('formats a sale price', () => {
    expect(
      getObjectPriceLabel({
        dealType: 'sale',
        price: 12500000,
      })
    ).toBe(`${ruNumber(12500000)} ₽`);
  });

  it('falls back to a request price when there is no value', () => {
    expect(getObjectPriceLabel({ dealType: 'rent' })).toBe('Цена по запросу');
    expect(getObjectPriceLabel({ dealType: 'sale', price: null })).toBe('Цена по запросу');
  });
});

describe('getObjectOldPriceLabel', () => {
  it('formats a previous sale price', () => {
    expect(
      getObjectOldPriceLabel({
        dealType: 'sale',
        price: 9_000_000,
        oldPrice: 10_000_000,
      })
    ).toBe(`${ruNumber(10000000)} ₽`);
  });

  it('formats a previous rent price range per square meter', () => {
    expect(
      getObjectOldPriceLabel({
        dealType: 'rent',
        oldPricePerSqmMin: 900,
        oldPricePerSqm: 1200,
      })
    ).toBe(`от ${ruNumber(900)} ₽/м²`);
  });

  it('prefers a previous price label', () => {
    expect(
      getObjectOldPriceLabel({
        dealType: 'sale',
        oldPrice: 100,
        oldPriceLabel: 'Договорная',
      })
    ).toBe('Договорная');
  });

  it('returns null when there was no previous price', () => {
    expect(getObjectOldPriceLabel({ dealType: 'sale', price: 100 })).toBeNull();
    expect(getObjectOldPriceLabel({ dealType: 'rent' })).toBeNull();
  });
});

describe('getObjectPricePerSqmLabel', () => {
  it('derives price per square meter for sale objects', () => {
    expect(
      getObjectPricePerSqmLabel({ dealType: 'sale', price: 10_000_000, area: 200 })
    ).toBe(`${ruNumber(50000)} ₽/м²`);
  });

  it('prefers the stored price per square meter', () => {
    expect(
      getObjectPricePerSqmLabel({
        dealType: 'sale',
        price: 10_000_000,
        area: 200,
        pricePerSqm: 45_000,
      })
    ).toBe(`${ruNumber(45000)} ₽/м²`);
  });

  it('formats rent price per square meter', () => {
    expect(
      getObjectPricePerSqmLabel({
        dealType: 'rent',
        pricePerSqm: 3500,
        pricePerSqmMin: 2500,
      })
    ).toBe(`от ${ruNumber(2500)} ₽/м²`);
  });

  it('returns null without price data', () => {
    expect(getObjectPricePerSqmLabel({ dealType: 'sale', price: 100 })).toBeNull();
  });
});

describe('getObjectDiscountPercent', () => {
  it('calculates a discount for a reduced sale price', () => {
    expect(
      getObjectDiscountPercent({
        dealType: 'sale',
        oldPrice: 10_000_000,
        price: 9_000_000,
      })
    ).toBe(10);
  });

  it('returns null when the price increased or did not change', () => {
    expect(
      getObjectDiscountPercent({
        dealType: 'sale',
        oldPrice: 9_000_000,
        price: 10_000_000,
      })
    ).toBeNull();
    expect(
      getObjectDiscountPercent({
        dealType: 'sale',
        oldPrice: 10_000_000,
        price: 10_000_000,
      })
    ).toBeNull();
  });
});

describe('getDealTypeLabel', () => {
  it('labels rent and sale objects', () => {
    expect(getDealTypeLabel('rent')).toBe('Аренда');
    expect(getDealTypeLabel('sale')).toBe('Продажа');
    expect(getDealTypeLabel(undefined)).toBe('Продажа');
  });
});
