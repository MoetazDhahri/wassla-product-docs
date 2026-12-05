import { useRouter } from 'expo-router';
import { AuthGate } from '../../src/auth/AuthGate';
import { WalletScreen } from '../../src/features/wallet/WalletScreen';

export default function Wallet() {
  const router = useRouter();
  return (
    <AuthGate>
      <WalletScreen
        onWithdraw={() => router.push('/wallet/withdraw')}
        onTopUp={() => router.push('/wallet/topup')}
        onSeeAll={() => router.push('/transactions')}
        onOpenReceipt={(id) => router.push({ pathname: '/receipts/[id]', params: { id } })}
        onOpenPayoutSettings={() => router.push('/payout-settings')}
        onOpenCard={() => router.push('/cards')}
        onVerify={() => router.push('/verification')}
      />
    </AuthGate>
  );
}
