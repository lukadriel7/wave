import { describe, expect, it } from 'vitest';
import { hasEmptyBody, isJsonContentType } from '../../src/core/http/http-response.js';
import { buildQueryString } from '../../src/core/http/query.js';

describe('buildQueryString', () => {
  it('returns an empty string when nothing is set', () => {
    expect(buildQueryString(undefined)).toBe('');
    expect(buildQueryString({})).toBe('');
    expect(buildQueryString({ a: undefined, b: null })).toBe('');
  });

  it('serializes strings, numbers and booleans', () => {
    expect(buildQueryString({ date: '2022-10-25', first: 10, include_subaccounts: true })).toBe(
      '?date=2022-10-25&first=10&include_subaccounts=true',
    );
    expect(buildQueryString({ include_subaccounts: false })).toBe('?include_subaccounts=false');
  });

  it('encodes reserved characters', () => {
    expect(buildQueryString({ client_reference: 'FAH.4827 1734&x' })).toBe(
      '?client_reference=FAH.4827+1734%26x',
    );
  });
});

describe('response helpers', () => {
  it('detects empty bodies', () => {
    expect(hasEmptyBody({ status: 200, headers: {}, bodyText: '' })).toBe(true);
    expect(hasEmptyBody({ status: 200, headers: {}, bodyText: '   ' })).toBe(true);
    expect(hasEmptyBody({ status: 204, headers: {}, bodyText: '{}' })).toBe(true);
    expect(hasEmptyBody({ status: 200, headers: {}, bodyText: '{}' })).toBe(false);
  });

  it('detects JSON content types', () => {
    expect(isJsonContentType({})).toBe(true);
    expect(isJsonContentType({ 'content-type': 'application/json; charset=utf-8' })).toBe(true);
    expect(isJsonContentType({ 'content-type': 'text/html' })).toBe(false);
  });
});
