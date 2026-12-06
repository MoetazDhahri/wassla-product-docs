import { Linking, Platform } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { PayScreen } from '../../../src/features/buyer/PayScreen';

/** Where the partner sends the buyer back: this site on the web, the app scheme on a phone. */
function returnUrlFor(id: string, token?: string): string {
  const query = token ? `?t=${encodeURIComponent(token)}` : '';
  const path = `/o/${id}/return${query}`;
  if (Platform.OS === 'web' && typeof window !== 'undefined')
    return `${window.location.origin}${path}`;
  return `wassla:/${path}`;
}

export default function Pay() {
  const router = useRouter();
  const { id, t } = useLocalSearchParams<{ id: string; t?: string }>();
  const params = t ? { id, t } : { id };
  return (
    <PayScreen
      orderId={id}
      token={t ?? null}
      returnUrl={returnUrlFor(id, t)}
      autoLanguage
      onStarted={(session) => {
        // The partner's page is the only place a card is entered. The return page then reads the result.
        if (session.redirect_url) void Linking.openURL(session.redirect_url);
        router.replace({ pathname: '/o/[id]/return', params });
      }}
      onCheck={() => router.replace({ pathname: '/o/[id]/return', params })}
      onViewOrder={() => router.replace({ pathname: '/o/[id]', params })}
    />
  );
}
