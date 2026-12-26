import { MatchCentreView } from '@/components/MatchCentreView';

export default async function MatchDetailPage({
  params,
}: {
  params: Promise<{ matchId: string }>;
}) {
  const { matchId } = await params;
  return <MatchCentreView matchId={matchId} />;
}
