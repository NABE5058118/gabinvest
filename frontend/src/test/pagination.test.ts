import { describe, it, expect } from 'vitest';
import { buildPageItems } from '../utils/pagination';

describe('buildPageItems', () => {
  it('returns no items for a single page', () => {
    expect(buildPageItems(1, 1)).toEqual([]);
  });

  it('returns every page when there are at most 7', () => {
    expect(buildPageItems(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('adds ellipsis around the current page', () => {
    expect(buildPageItems(5, 20)).toEqual([1, 'ellipsis', 4, 5, 6, 'ellipsis', 20]);
  });

  it('keeps the current page near the start', () => {
    expect(buildPageItems(2, 20)).toEqual([1, 2, 3, 'ellipsis', 20]);
  });

  it('keeps the current page near the end', () => {
    expect(buildPageItems(19, 20)).toEqual([1, 'ellipsis', 18, 19, 20]);
  });
});
