import { useLocalSearchParams, useRouter } from 'expo-router';
import { CheckoutScreen } from '../../../src/features/buyer/CheckoutScreen';

export default function Checkout() {
  const router = useRouter();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  return (
    <CheckoutScreen
      slug={slug}
      autoLanguage
      onBack={() => router.replace({ pathname: '/p/[slug]', params: { slug } })}
      onPlaced={(id) => router.replace({ pathname: '/o/[id]/pay', params: { id } })}
    />
  );
}
