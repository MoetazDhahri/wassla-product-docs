export { foldOrderEvents } from './fold.ts';

export {
  buildTransactions,
  filterTransactions,
  paginateTransactions,
  receiptFor,
} from './transactions.ts';
export type { Page, PageInput, ReadModelOptions, TransactionFilter } from './transactions.ts';

export { DASHBOARD_BUCKETS, buildDashboard } from './dashboard.ts';
export type { DashboardOptions } from './dashboard.ts';

export { fromMoneyOrders, moneyOrderEvents } from './adapters.ts';
export type { MoneyOrderRow } from './adapters.ts';

export { toDashboardView, toTransactionListView, toTransactionView } from './views.ts';
export type { DashboardView, TransactionListView, TransactionView } from './views.ts';

export { ReadModelError } from './types.ts';
export type {
  Currency,
  DashboardSummary,
  OrderEvent,
  OrderEventRecord,
  OrderProjection,
  OrderSnapshot,
  OrderState,
  ReceiptData,
  TransactionRow,
} from './types.ts';
