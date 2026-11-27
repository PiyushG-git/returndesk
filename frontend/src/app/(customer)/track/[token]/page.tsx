import type { Metadata } from 'next';
import { TrackingScreen } from './tracking-screen';

export const metadata: Metadata = { title: 'Track your return' };

export default async function TrackPage({ params }: PageProps<'/track/[token]'>) {
  const { token } = await params;
  return <TrackingScreen token={token} />;
}
