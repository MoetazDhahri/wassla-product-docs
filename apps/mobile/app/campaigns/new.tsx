import { useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { CreateCampaignScreen } from '../../src/features/crowdfunding/CreateCampaignScreen';

export default function NewCampaign() {
  const router = useRouter();
  return (
    <AuthGate>
      <CreateCampaignScreen
        onBack={() => router.replace('/campaigns')}
        onCreated={(campaign) =>
          router.replace({ pathname: '/campaigns/[id]', params: { id: campaign.id } })
        }
      />
    </AuthGate>
  );
}
