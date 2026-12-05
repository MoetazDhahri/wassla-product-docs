import type { ChipTone } from '@wassla/ui';
import type { MessageKey } from '../../i18n/messages';
import type { LinkStatus } from './fetch-links';

interface StatusLook {
  tone: ChipTone;
  glyph: string;
  labelKey: MessageKey;
}

/** How each link status is shown: a symbol and words, on a tint. Never colour alone. */
const LINK_STATUS: Record<LinkStatus, StatusLook> = {
  ACTIVE: { tone: 'success', glyph: '●', labelKey: 'links.status.ACTIVE' },
  PAUSED: { tone: 'warning', glyph: '‖', labelKey: 'links.status.PAUSED' },
  DISABLED: { tone: 'neutral', glyph: '✕', labelKey: 'links.status.DISABLED' },
  EXPIRED: { tone: 'neutral', glyph: '◷', labelKey: 'links.status.EXPIRED' },
  SOLD_OUT: { tone: 'warning', glyph: '■', labelKey: 'links.status.SOLD_OUT' },
};

const UNKNOWN_STATUS: StatusLook = {
  tone: 'neutral',
  glyph: '✕',
  labelKey: 'links.status.DISABLED',
};

/** A status the app does not know yet (the contract may grow) is shown as disabled, not hidden. */
export function linkStatusLook(status: string): StatusLook {
  const known: Partial<Record<string, StatusLook>> = LINK_STATUS;
  return known[status] ?? UNKNOWN_STATUS;
}
