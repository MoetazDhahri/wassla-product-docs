import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TAB_PATH, TabBar, hidesSellerChrome, tabForPath } from '../src/components/TabBar';
import { TopBar } from '../src/components/TopBar';
import { I18nProvider } from '../src/i18n/I18nProvider';

afterEach(cleanup);

describe('tabForPath', () => {
  it('lights the tab a route belongs to', () => {
    expect(tabForPath('/')).toBe('home');
    expect(tabForPath('/orders')).toBe('orders');
    expect(tabForPath('/orders/abc')).toBe('orders');
    expect(tabForPath('/links/new')).toBe('newLink');
    expect(tabForPath('/wallet/topup')).toBe('wallet');
    expect(tabForPath('/assistant')).toBe('assistant');
  });

  it('lights nothing for routes with no tab', () => {
    expect(tabForPath('/links')).toBeNull();
    expect(tabForPath('/transactions')).toBeNull();
    expect(tabForPath('/settings')).toBeNull();
  });
});

describe('hidesSellerChrome', () => {
  it('hides the seller bars on the buyer pages only', () => {
    expect(hidesSellerChrome('/p/atelier-hamdi')).toBe(true);
    expect(hidesSellerChrome('/o/123/confirm')).toBe(true);
    expect(hidesSellerChrome('/c/school-trip')).toBe(true);
    expect(hidesSellerChrome('/campaigns')).toBe(false);
    expect(hidesSellerChrome('/orders')).toBe(false);
    expect(hidesSellerChrome('/products')).toBe(false);
  });
});

describe('TabBar', () => {
  it('shows five labelled tabs and marks the active one', () => {
    render(
      <I18nProvider>
        <TabBar active="orders" onSelect={vi.fn()} />
      </I18nProvider>,
    );
    expect(screen.getAllByRole('tab')).toHaveLength(5);
    expect(screen.getByRole('tab', { name: 'Orders' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: 'Home' }).getAttribute('aria-selected')).toBe('false');
    expect(screen.getByRole('tab', { name: 'New link' })).toBeTruthy();
  });

  it('reports the tab the seller taps, and each tab has a route', () => {
    const onSelect = vi.fn();
    render(
      <I18nProvider>
        <TabBar active="home" onSelect={onSelect} />
      </I18nProvider>,
    );
    fireEvent.click(screen.getByTestId('tab-wallet'));
    expect(onSelect).toHaveBeenCalledWith('wallet');
    expect(TAB_PATH.wallet).toBe('/wallet');
  });

  it('is labelled in French and darija', () => {
    const { unmount } = render(
      <I18nProvider initialLang="fr">
        <TabBar active={null} onSelect={vi.fn()} />
      </I18nProvider>,
    );
    expect(screen.getByRole('tab', { name: 'Commandes' })).toBeTruthy();
    unmount();
    render(
      <I18nProvider initialLang="ar-TN">
        <TabBar active={null} onSelect={vi.fn()} />
      </I18nProvider>,
    );
    expect(screen.getByRole('tab', { name: 'الطلبات' })).toBeTruthy();
  });
});

describe('TopBar', () => {
  it('names the unread count in the button label, not only in the badge', () => {
    render(
      <I18nProvider>
        <TopBar unread={3} onNotifications={vi.fn()} onAccount={vi.fn()} />
      </I18nProvider>,
    );
    expect(screen.getByRole('button', { name: '3 unread notifications' })).toBeTruthy();
  });

  it('opens notifications and the account', () => {
    const onNotifications = vi.fn();
    const onAccount = vi.fn();
    render(
      <I18nProvider>
        <TopBar unread={0} onNotifications={onNotifications} onAccount={onAccount} />
      </I18nProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    fireEvent.click(screen.getByRole('button', { name: 'Account and settings' }));
    expect(onNotifications).toHaveBeenCalledOnce();
    expect(onAccount).toHaveBeenCalledOnce();
  });
});
