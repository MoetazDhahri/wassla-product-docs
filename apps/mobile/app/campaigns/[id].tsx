import { useLocalSearchParams, useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { CampaignDetailScreen } from '../../src/features/crowdfunding/CampaignDetailScreen';

export default function CampaignDetail() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <AuthGate>
      <CampaignDetailScreen
        campaignId={id}
        onBack={() => router.replace('/campaigns')}
        onOpenContract={(campaignId) =>
          router.push({ pathname: '/campaigns/contract/[id]', params: { id: campaignId } })
        }
      />
    </AuthGate>
  );
}
