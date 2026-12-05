import { useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { sectionPath } from '../../src/components/SectionNav';
import { LinksScreen } from '../../src/features/links/LinksScreen';

export default function Index() {
  const router = useRouter();
  return (
    <AuthGate>
      <LinksScreen
        onCreate={() => router.push('/links/new')}
        onOpen={(id) => router.push({ pathname: '/links/[id]', params: { id } })}
        onNavigate={(section) => router.replace(sectionPath(section))}
      />
    </AuthGate>
  );
}
