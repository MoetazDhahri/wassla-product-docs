import { useLocalSearchParams, useRouter } from 'expo-router';
import { PublicCampaignScreen } from '../../../src/features/crowdfunding/PublicCampaignScreen';

export default function PublicCampaign() {
  const router = useRouter();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  return (
    <PublicCampaignScreen
      slug={slug}
      autoLanguage
      onPledge={() => router.push({ pathname: '/c/[slug]/pledge', params: { slug } })}
    />
  );
}
