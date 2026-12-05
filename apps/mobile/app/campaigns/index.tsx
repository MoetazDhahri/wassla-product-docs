import { useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { CampaignsScreen } from '../../src/features/crowdfunding/CampaignsScreen';

export default function Campaigns() {
  const router = useRouter();
  return (
    <AuthGate>
      <CampaignsScreen
        onOpen={(id) => router.push({ pathname: '/campaigns/[id]', params: { id } })}
        onCreate={() => router.push('/campaigns/new')}
      />
    </AuthGate>
  );
}
