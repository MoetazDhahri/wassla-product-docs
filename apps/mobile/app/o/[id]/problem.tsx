import { useLocalSearchParams, useRouter } from 'expo-router';
import { ReportProblemScreen } from '../../../src/features/buyer/ReportProblemScreen';

export default function ReportProblem() {
  const router = useRouter();
  const { id, t } = useLocalSearchParams<{ id: string; t?: string }>();
  const params = t ? { id, t } : { id };
  return (
    <ReportProblemScreen
      orderId={id}
      token={t ?? null}
      autoLanguage
      onViewOrder={() => router.replace({ pathname: '/o/[id]', params })}
    />
  );
}
