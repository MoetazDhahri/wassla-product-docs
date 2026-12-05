import { useLocalSearchParams, useRouter } from 'expo-router';
import { BuyerOrderScreen } from '../../../src/features/buyer/BuyerOrderScreen';

/** The emailed link carries the buyer token as `t`; right after checkout the saved one is used. */
export default function BuyerOrder() {
  const router = useRouter();
  const { id, t } = useLocalSearchParams<{ id: string; t?: string }>();
  const params = t ? { id, t } : { id };
  return (
    <BuyerOrderScreen
      orderId={id}
      token={t ?? null}
      autoLanguage
      onArrived={() => router.push({ pathname: '/o/[id]/confirm', params })}
      onProblem={() => router.push({ pathname: '/o/[id]/problem', params })}
      onPay={() => router.push({ pathname: '/o/[id]/pay', params })}
    />
  );
}
