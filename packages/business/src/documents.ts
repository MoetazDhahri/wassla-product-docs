import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import fontkit from '@pdf-lib/fontkit';
import reshaper from 'arabic-persian-reshaper';
import bidiFactoryImport, { type Bidi } from 'bidi-js';
import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import qrcode from 'qrcode-generator';

import type { Invoice, MonthlyStatement } from './exports.ts';
import type { PassportDocument, PassportSeller } from './types.ts';

export type DocumentLocale = 'ar-TN' | 'fr' | 'en';

const bidi = (bidiFactoryImport as unknown as () => Bidi)();
const FONT_URL = new URL('../assets/NotoNaskhArabic-Regular.ttf', import.meta.url);
let fontBytesPromise: Promise<Uint8Array> | undefined;

function isRtl(locale: DocumentLocale): boolean {
  return locale === 'ar-TN';
}

function prepare(text: string, rtl: boolean): string {
  const shaped = reshaper.ArabicShaper.convertArabic(text);
  if (!rtl) return shaped;
  const levels = bidi.getEmbeddingLevels(shaped, 'rtl');
  return bidi.getReorderedString(shaped, levels);
}

async function embedFont(document: PDFDocument): Promise<PDFFont> {
  document.registerFontkit(fontkit);
  fontBytesPromise ??= readFile(fileURLToPath(FONT_URL));
  return document.embedFont(await fontBytesPromise, { subset: true });
}

function draw(
  page: PDFPage,
  font: PDFFont,
  text: string,
  x: number,
  y: number,
  options: {
    size?: number;
    rtl?: boolean;
    color?: ReturnType<typeof rgb>;
    maxWidth?: number;
  } = {},
): void {
  const size = options.size ?? 10;
  const rtl = options.rtl ?? false;
  const prepared = prepare(text, rtl);
  const color = options.color ?? rgb(0.12, 0.15, 0.2);
  let value = prepared;
  if (options.maxWidth) {
    while (value.length > 0 && font.widthOfTextAtSize(value, size) > options.maxWidth) {
      value = value.slice(0, -1);
    }
  }
  const width = font.widthOfTextAtSize(value, size);
  page.drawText(value, {
    x: rtl ? x - width : x,
    y,
    size,
    font,
    color,
  });
}

function title(page: PDFPage, font: PDFFont, text: string, rtl: boolean): void {
  draw(page, font, text, rtl ? 545 : 50, 790, {
    size: 20,
    rtl,
    color: rgb(0.05, 0.15, 0.35),
  });
}

function drawQr(page: PDFPage, content: string, x: number, y: number, size: number): void {
  const qr = qrcode(0, 'M');
  qr.addData(content);
  qr.make();
  const count = qr.getModuleCount();
  const cell = size / count;
  for (let row = 0; row < count; row += 1) {
    for (let column = 0; column < count; column += 1) {
      if (!qr.isDark(row, column)) continue;
      page.drawRectangle({
        x: x + column * cell,
        y: y + size - (row + 1) * cell,
        width: cell + 0.2,
        height: cell + 0.2,
        color: rgb(0, 0, 0),
      });
    }
  }
}

function localeLabel(locale: DocumentLocale, key: string): string {
  const labels: Record<DocumentLocale, Record<string, string>> = {
    en: {
      invoice: 'Invoice',
      statement: 'Monthly statement',
      passport: 'Wassla Passport',
      seller: 'Seller',
      buyer: 'Buyer',
      total: 'Total',
      fee: 'Wassla fee',
      net: 'Net to seller',
      simulation: 'SIMULATION — not a real transaction',
      legal: 'Not a legal e-invoice unless produced by an approved provider.',
      period: 'Period',
      income: 'Income',
      expenses: 'Expenses',
      activity: 'Activity',
      transactions: 'Transactions',
      months: 'Months',
      averageIncome: 'Average monthly income',
      averageExpenses: 'Average monthly expenses',
      shares: 'Income by evidence grade',
      products: 'Top products',
      scores: 'Scores',
      verify: 'Verify at',
      issued: 'Issued',
    },
    fr: {
      invoice: 'Facture',
      statement: 'Relevé mensuel',
      passport: 'Passeport Wassla',
      seller: 'Vendeur',
      buyer: 'Acheteur',
      total: 'Total',
      fee: 'Frais Wassla',
      net: 'Net vendeur',
      simulation: 'SIMULATION — transaction fictive',
      legal:
        "Ce document n'est pas une facture électronique légale sauf s'il est produit par un fournisseur agréé.",
      period: 'Période',
      income: 'Revenus',
      expenses: 'Dépenses',
      activity: 'Activité',
      transactions: 'Transactions',
      months: 'Mois',
      averageIncome: 'Revenu mensuel moyen',
      averageExpenses: 'Dépenses mensuelles moyennes',
      shares: 'Revenus par grade de preuve',
      products: 'Meilleurs produits',
      scores: 'Scores',
      verify: 'Vérifier sur',
      issued: 'Émis le',
    },
    'ar-TN': {
      invoice: 'فاتورة',
      statement: 'كشف شهري',
      passport: 'باسبور Wassla',
      seller: 'البائع',
      buyer: 'المشتري',
      total: 'المجموع',
      fee: 'عمولة Wassla',
      net: 'الصافي للبائع',
      simulation: 'محاكاة — موش معاملة حقيقية',
      legal: 'موش فاتورة إلكترونية قانونية إلا إذا صدرت من مزود معتمد.',
      period: 'الفترة',
      income: 'المداخيل',
      expenses: 'المصاريف',
      activity: 'النشاط',
      transactions: 'المعاملات',
      months: 'الأشهر',
      averageIncome: 'معدل المدخول الشهري',
      averageExpenses: 'معدل المصاريف الشهرية',
      shares: 'المداخيل حسب درجة الدليل',
      products: 'أفضل المنتجات',
      scores: 'النقاط',
      verify: 'تحقق من',
      issued: 'صدر في',
    },
  };
  return labels[locale][key] ?? key;
}

function money(minor: number, currency: string): string {
  return `${(minor / 100).toFixed(2)} ${currency}`;
}

export async function renderInvoicePdf(
  invoice: Invoice,
  locale: DocumentLocale = 'fr',
): Promise<Uint8Array> {
  const rtl = isRtl(locale);
  const document = await PDFDocument.create();
  const page = document.addPage([595.28, 841.89]);
  const font = await embedFont(document);
  title(page, font, localeLabel(locale, 'invoice'), rtl);
  let y = 740;
  draw(page, font, `${localeLabel(locale, 'seller')}: ${invoice.seller.name}`, rtl ? 545 : 50, y, {
    rtl,
  });
  y -= 16;
  draw(page, font, `${localeLabel(locale, 'buyer')}: ${invoice.buyer.name}`, rtl ? 545 : 50, y, {
    rtl,
  });
  y -= 30;
  for (const line of invoice.lines) {
    draw(page, font, line.description, rtl ? 545 : 50, y, { rtl, maxWidth: 380 });
    draw(page, font, money(line.amountMinor, invoice.currency), rtl ? 50 : 545, y, { rtl: !rtl });
    y -= 18;
  }
  y -= 10;
  draw(
    page,
    font,
    `${localeLabel(locale, 'total')}: ${money(invoice.totalMinor, invoice.currency)}`,
    rtl ? 545 : 50,
    y,
    { rtl },
  );
  y -= 16;
  draw(
    page,
    font,
    `${localeLabel(locale, 'fee')}: ${money(invoice.feeMinor, invoice.currency)}`,
    rtl ? 545 : 50,
    y,
    { rtl },
  );
  y -= 16;
  draw(
    page,
    font,
    `${localeLabel(locale, 'net')}: ${money(invoice.netMinor, invoice.currency)}`,
    rtl ? 545 : 50,
    y,
    { rtl },
  );
  y -= 36;
  draw(page, font, localeLabel(locale, 'legal'), rtl ? 545 : 50, y, {
    rtl,
    size: 8,
    maxWidth: 490,
  });
  y -= 18;
  draw(page, font, localeLabel(locale, 'simulation'), rtl ? 545 : 50, y, {
    rtl,
    size: 8,
    color: rgb(0.6, 0.1, 0.1),
  });
  return document.save();
}

export async function renderStatementPdf(
  statement: MonthlyStatement,
  locale: DocumentLocale = 'fr',
): Promise<Uint8Array> {
  const rtl = isRtl(locale);
  const document = await PDFDocument.create();
  const page = document.addPage([595.28, 841.89]);
  const font = await embedFont(document);
  title(page, font, localeLabel(locale, 'statement'), rtl);
  let y = 740;
  const period = `${statement.year}-${String(statement.month).padStart(2, '0')}`;
  draw(page, font, `${localeLabel(locale, 'period')}: ${period}`, rtl ? 545 : 50, y, { rtl });
  y -= 20;
  draw(
    page,
    font,
    `${localeLabel(locale, 'income')}: ${money(statement.summary.incomeMinor, statement.currency)}`,
    rtl ? 545 : 50,
    y,
    { rtl },
  );
  y -= 16;
  draw(
    page,
    font,
    `${localeLabel(locale, 'expenses')}: ${money(statement.summary.expensesMinor, statement.currency)}`,
    rtl ? 545 : 50,
    y,
    { rtl },
  );
  y -= 16;
  draw(
    page,
    font,
    `${localeLabel(locale, 'total')}: ${money(statement.summary.netMinor, statement.currency)}`,
    rtl ? 545 : 50,
    y,
    { rtl },
  );
  y -= 30;
  draw(page, font, localeLabel(locale, 'products'), rtl ? 545 : 50, y, { rtl, size: 12 });
  y -= 18;
  for (const product of statement.topProducts) {
    draw(
      page,
      font,
      `${product.product} — ${money(product.amountMinor, statement.currency)}`,
      rtl ? 545 : 50,
      y,
      { rtl, maxWidth: 460 },
    );
    y -= 16;
  }
  draw(page, font, statement.disclaimer, rtl ? 545 : 50, 70, { rtl, size: 8, maxWidth: 490 });
  if (statement.simulation) {
    draw(page, font, localeLabel(locale, 'simulation'), rtl ? 545 : 50, 50, {
      rtl,
      size: 8,
      color: rgb(0.6, 0.1, 0.1),
    });
  }
  return document.save();
}

export async function renderPassportPdf(input: {
  document: PassportDocument;
  seller: PassportSeller;
  verificationUrl: string;
  locale?: DocumentLocale;
}): Promise<Uint8Array> {
  const locale = input.locale ?? 'fr';
  const rtl = isRtl(locale);
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595.28, 841.89]);
  const font = await embedFont(pdf);
  title(page, font, localeLabel(locale, 'passport'), rtl);
  let y = 740;
  const fields = input.document.fields;
  draw(page, font, fields.identity.name, rtl ? 545 : 50, y, { rtl, size: 14 });
  y -= 18;
  draw(
    page,
    font,
    `${fields.identity.activityType} — ${fields.identity.governorate}`,
    rtl ? 545 : 50,
    y,
    { rtl },
  );
  y -= 26;
  draw(
    page,
    font,
    `${localeLabel(locale, 'months')}: ${fields.activityMonths}`,
    rtl ? 545 : 50,
    y,
    { rtl },
  );
  y -= 16;
  draw(
    page,
    font,
    `${localeLabel(locale, 'transactions')}: ${fields.transactions}`,
    rtl ? 545 : 50,
    y,
    { rtl },
  );
  y -= 16;
  draw(
    page,
    font,
    `${localeLabel(locale, 'averageIncome')}: ${money(fields.averageMonthlyIncomeMinor, 'TND')}`,
    rtl ? 545 : 50,
    y,
    { rtl },
  );
  y -= 16;
  draw(
    page,
    font,
    `${localeLabel(locale, 'averageExpenses')}: ${money(fields.averageMonthlyExpensesMinor, 'TND')}`,
    rtl ? 545 : 50,
    y,
    { rtl },
  );
  y -= 24;
  draw(page, font, localeLabel(locale, 'shares'), rtl ? 545 : 50, y, { rtl, size: 12 });
  y -= 16;
  for (const share of fields.incomeShares) {
    draw(page, font, `Grade ${share.grade}: ${share.percent}%`, rtl ? 545 : 50, y, { rtl });
    y -= 14;
  }
  y -= 14;
  draw(page, font, localeLabel(locale, 'products'), rtl ? 545 : 50, y, { rtl, size: 12 });
  y -= 16;
  for (const product of fields.topProducts) {
    draw(
      page,
      font,
      `${product.product} — ${money(product.amountMinor, 'TND')}`,
      rtl ? 545 : 50,
      y,
      { rtl, maxWidth: 430 },
    );
    y -= 14;
  }
  if (input.document.scoresVisible && fields.scores) {
    y -= 10;
    draw(
      page,
      font,
      `${localeLabel(locale, 'scores')}: BHS ${fields.scores.bhs.score} · FRS ${fields.scores.frs.score}`,
      rtl ? 545 : 50,
      y,
      { rtl },
    );
    y -= 14;
    draw(page, font, fields.scores.bhs.fixedSentence, rtl ? 545 : 50, y, {
      rtl,
      size: 8,
      maxWidth: 460,
    });
    y -= 14;
  }
  draw(page, font, input.document.fixedSentence, rtl ? 545 : 50, y, {
    rtl,
    size: 8,
    maxWidth: 460,
  });
  drawQr(page, input.verificationUrl, 455, 45, 90);
  draw(page, font, `${localeLabel(locale, 'verify')}: ${input.verificationUrl}`, 50, 40, {
    size: 6,
    maxWidth: 380,
  });
  draw(
    page,
    font,
    `${localeLabel(locale, 'issued')}: ${input.document.issuedAt.toISOString()}`,
    50,
    28,
    {
      size: 6,
    },
  );
  return pdf.save();
}
