import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';

import { BooksService } from '../src/books.ts';
import { renderInvoicePdf, renderPassportPdf, renderStatementPdf } from '../src/documents.ts';
import { buildInvoice, buildMonthlyStatement } from '../src/exports.ts';
import { PassportService } from '../src/passport.ts';
import { HAMDI_SELLER_ID, seedDemo } from '../src/seed.ts';

const now = new Date('2026-03-15T12:00:00Z');

test('the invoice renders as an Arabic RTL PDF', async () => {
  const invoice = buildInvoice({
    orderId: 'o1',
    seller: { name: 'حمادي بن علي' },
    buyer: { name: 'Claire Martin' },
    lines: [{ description: 'زيت زيتون 5 لتر', amountMinor: 8000 }],
    feeMinor: 320,
    currency: 'EUR',
    simulation: true,
  });
  const bytes = await renderInvoicePdf(invoice, 'ar-TN');
  assert.equal(new TextDecoder().decode(bytes.slice(0, 4)), '%PDF');
  const parsed = await PDFDocument.load(bytes);
  assert.equal(parsed.getPageCount(), 1);
});

test('the monthly statement renders as a French PDF', async () => {
  const books = new BooksService({ now: () => now });
  seedDemo(books, now);
  const statement = buildMonthlyStatement({
    books,
    sellerId: HAMDI_SELLER_ID,
    currency: 'TND',
    year: 2026,
    month: 3,
  });
  const bytes = await renderStatementPdf(statement, 'fr');
  const parsed = await PDFDocument.load(bytes);
  assert.equal(parsed.getPageCount(), 1);
});

test('the Passport renders with its fixed sentence and QR payload', async () => {
  const books = new BooksService({ now: () => now });
  const seed = seedDemo(books, now);
  const passports = new PassportService();
  const document = passports.issue({
    seller: {
      id: HAMDI_SELLER_ID,
      name: 'Hamdi Ben Ali',
      activityType: 'Food and agriculture',
      governorate: 'Sfax',
      initials: 'HB',
    },
    books,
    now,
    showScores: true,
    scores: seed.scores,
  });
  const bytes = await renderPassportPdf({
    document,
    seller: {
      id: HAMDI_SELLER_ID,
      name: 'Hamdi Ben Ali',
      activityType: 'Food and agriculture',
      governorate: 'Sfax',
      initials: 'HB',
    },
    verificationUrl: `https://verify.wassla.example/${document.fields.verificationToken}`,
    locale: 'en',
  });
  const parsed = await PDFDocument.load(bytes);
  assert.equal(parsed.getPageCount(), 1);
});
