import { useLocalSearchParams, useRouter } from 'expo-router';
import { LinkPageScreen } from '../../../src/features/buyer/LinkPageScreen';

export default function PublicLink() {
  const router = useRouter();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  return (
    <LinkPageScreen
      slug={slug}
      autoLanguage
      onBuy={() => router.push({ pathname: '/p/[slug]/checkout', params: { slug } })}
    />
  );
}
