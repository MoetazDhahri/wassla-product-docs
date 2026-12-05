import { useLocalSearchParams, useRouter } from 'expo-router';
import { PaymentReturnScreen } from '../../../src/features/buyer/PaymentReturnScreen';

export default function PaymentReturn() {
  const router = useRouter();
  const { id, t } = useLocalSearchParams<{ id: string; t?: string }>();
  const params = t ? { id, t } : { id };
  return (
    <PaymentReturnScreen
      orderId={id}
      token={t ?? null}
      autoLanguage
      onViewOrder={() => router.replace({ pathname: '/o/[id]', params })}
      onRetryPay={() => router.replace({ pathname: '/o/[id]/pay', params })}
    />
  );
}
