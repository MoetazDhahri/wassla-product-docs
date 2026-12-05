import { useLocalSearchParams, useRouter } from 'expo-router';
import { ConfirmArrivalScreen } from '../../../src/features/buyer/ConfirmArrivalScreen';

export default function ConfirmArrival() {
  const router = useRouter();
  const { id, t } = useLocalSearchParams<{ id: string; t?: string }>();
  const params = t ? { id, t } : { id };
  return (
    <ConfirmArrivalScreen
      orderId={id}
      token={t ?? null}
      autoLanguage
      onViewOrder={() => router.replace({ pathname: '/o/[id]', params })}
      onProblem={() => router.replace({ pathname: '/o/[id]/problem', params })}
    />
  );
}
