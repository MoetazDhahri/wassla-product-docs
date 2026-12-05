import { describe, expect, it } from 'vitest';
import {
  EMPTY_VALUES,
  previewTotal,
  validateAll,
  validateField,
} from '../src/features/create-link/validate';

const valid = {
  ...EMPTY_VALUES,
  title: 'Chemise coton',
  price: '70',
  quantity: '1',
  shipping: '10',
};

describe('validateAll', () => {
  it('builds the contract body in integer minor units', () => {
    expect(validateAll({ ...valid, description: ' Taille M ' })).toEqual({
      ok: true,
      body: {
        title: 'Chemise coton',
        amount_minor: 7000,
        currency: 'EUR',
        shipping_minor: 1000,
        quantity: 1,
        description: 'Taille M',
      },
    });
  });

  it('omits an empty description instead of sending an empty string', () => {
    const result = validateAll(valid);
    expect(result.ok && 'description' in result.body).toBe(false);
  });

  it('reports each broken field', () => {
    const result = validateAll({
      title: ' ',
      description: '',
      price: 'abc',
      quantity: '0',
      shipping: '-1',
    });
    expect(result).toEqual({
      ok: false,
      errors: {
        title: 'titleRequired',
        price: 'priceInvalid',
        quantity: 'quantityInvalid',
        shipping: 'shippingInvalid',
      },
    });
  });

  it('blocks a total under the minimum order (BR-ORD-10 floor)', () => {
    expect(validateField('price', { ...valid, price: '5', shipping: '0' })).toBe('priceTooLow');
    expect(validateField('price', { ...valid, price: '10', shipping: '0' })).toBeUndefined();
  });

  it('rejects a quantity above 99', () => {
    expect(validateField('quantity', { ...valid, quantity: '100' })).toBe('quantityInvalid');
  });
});

describe('previewTotal', () => {
  it('is price x quantity + shipping', () => {
    expect(previewTotal({ ...valid, quantity: '3' })).toBe(7000 * 3 + 1000);
  });

  it('is null while an input is incomplete', () => {
    expect(previewTotal({ ...valid, price: '' })).toBeNull();
  });
});
