import Landing from '../components/Landing';
import { getExamples } from '../lib/examples';

// Rebuild the page at most once an hour, so new prices show up without a deploy
export const revalidate = 3600;

export default async function LandingPage() {
  return <Landing {...await getExamples()} />;
}
