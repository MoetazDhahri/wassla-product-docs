import { useLocalSearchParams, useRouter } from 'expo-router';
import { AuthGate } from '../../../src/auth/AuthGate';
import { CampaignContractScreen } from '../../../src/features/crowdfunding/CampaignContractScreen';

export default function CampaignContract() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <AuthGate>
      <CampaignContractScreen
        campaignId={id}
        onBack={() => router.replace({ pathname: '/campaigns/[id]', params: { id } })}
      />
    </AuthGate>
  );
}
