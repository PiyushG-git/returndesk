import { RequestDetailScreen } from './request-detail-screen';

export default async function RequestPage({ params }: PageProps<'/requests/[reference]'>) {
  const { reference } = await params;
  return <RequestDetailScreen reference={decodeURIComponent(reference).toUpperCase()} />;
}
