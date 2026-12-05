import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HOME_TOOLS, HomeTools } from '../src/features/home/HomeTools';
import { I18nProvider } from '../src/i18n/I18nProvider';
import { messages } from '../src/i18n/messages';

afterEach(cleanup);

function mount(onOpen = vi.fn(), lang: 'en' | 'fr' | 'ar-TN' = 'en') {
  render(
    <I18nProvider initialLang={lang}>
      <HomeTools onOpen={onOpen} />
    </I18nProvider>,
  );
  return onOpen;
}

describe('HomeTools', () => {
  it('opens each shortcut at its route', () => {
    const onOpen = mount();
    for (const tool of HOME_TOOLS) {
      fireEvent.click(screen.getByTestId(`home-tool-${tool.key}`));
      expect(onOpen).toHaveBeenLastCalledWith(tool.path);
    }
    fireEvent.click(screen.getByTestId('home-withdraw'));
    expect(onOpen).toHaveBeenLastCalledWith('/wallet/withdraw');
    fireEvent.click(screen.getByTestId('home-topup'));
    expect(onOpen).toHaveBeenLastCalledWith('/wallet/topup');
    fireEvent.click(screen.getByTestId('home-ask'));
    expect(onOpen).toHaveBeenLastCalledWith('/assistant');
  });

  it('names every shortcut in words, in all three languages', () => {
    for (const lang of ['en', 'fr', 'ar-TN'] as const) {
      for (const tool of HOME_TOOLS) {
        const text = (messages[lang] as Record<string, string>)[`home.tools.${tool.key}`];
        expect(text, `${lang} ${tool.key}`).toBeTruthy();
      }
    }
    mount();
    expect(screen.getByRole('button', { name: 'Books' })).toBeTruthy();
  });

  it('points every shortcut at a screen that exists', async () => {
    const { existsSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    for (const tool of HOME_TOOLS) {
      const dir = resolve(__dirname, '../app', tool.path.slice(1));
      expect(
        existsSync(dir) || existsSync(`${dir}.tsx`) || existsSync(resolve(dir, 'index.tsx')),
        tool.path,
      ).toBe(true);
    }
  });
});
