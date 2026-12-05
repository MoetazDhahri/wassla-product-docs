import { Linking, Platform } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { PledgeScreen } from '../../../src/features/crowdfunding/PledgeScreen';
import { PledgeStatusScreen } from '../../../src/features/crowdfunding/PledgeStatusScreen';

/**
 * Where the partner sends the backer back: this page. The pledge id is not known until the pledge
 * exists, so the partner address carries none; the backer's emailed link carries `pledge` and `t`.
 */
function returnUrlFor(slug: string): string {
  const path = `/c/${slug}/pledge`;
  if (Platform.OS === 'web' && typeof window !== 'undefined')
    return `${window.location.origin}${path}`;
  return `wassla:/${path}`;
}

export default function Pledge() {
  const router = useRouter();
  const { slug, pledge, t } = useLocalSearchParams<{ slug: string; pledge?: string; t?: string }>();
  const hasReturned = pledge !== undefined || t !== undefined;

  if (hasReturned) {
    return (
      <PledgeStatusScreen
        pledgeId={pledge ?? null}
        token={t ?? null}
        autoLanguage
        onViewCampaign={() => router.replace({ pathname: '/c/[slug]', params: { slug } })}
      />
    );
  }

  return (
    <PledgeScreen
      slug={slug}
      returnUrl={returnUrlFor(slug)}
      autoLanguage
      onBack={() => router.replace({ pathname: '/c/[slug]', params: { slug } })}
      onStarted={(session, pledgeId) => {
        // Show the status page first, so the backer who comes back finds it. The partner's page is
        // the only place a card is entered.
        router.replace({ pathname: '/c/[slug]/pledge', params: { slug, pledge: pledgeId } });
        if (session.redirect_url) void Linking.openURL(session.redirect_url);
      }}
    />
  );
}
