import fallback from './example.json';   // saved from /examples, for when the API can't be reached during a build

export interface ExampleRun {
  ticker: string;
  strategy: string;
  total_return: number;
  hold_return: number;
  checks: { hold: boolean; luck: boolean; walk: boolean };
}

export interface Examples {
  featured: ExampleRun & { dates: string[]; equity: number[]; hold: number[] };
  runs: ExampleRun[];
}

/** Landing page results. Server only. */
export async function getExamples(): Promise<Examples> {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000'}/examples`, {
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) throw new Error(`/examples returned ${res.status}`);
    return await res.json();
  } catch (e) {
    // On the live site, throwing makes Next.js keep serving the last good page and try again later
    if (process.env.NODE_ENV === 'production' && process.env.NEXT_PHASE !== 'phase-production-build') throw e;
    console.warn('Using saved landing page results:', e);
    return fallback;
  }
}
