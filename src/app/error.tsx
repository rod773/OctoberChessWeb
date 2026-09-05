'use client';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div style={{ color: '#c9a84c', background: '#0a0a0a', padding: '2rem', fontFamily: 'monospace' }}>
      <h2>Something went wrong:</h2>
      <pre style={{ color: '#ff6b6b', whiteSpace: 'pre-wrap' }}>
        {error.message}
        {'\n\n'}
        {error.stack}
      </pre>
      <button onClick={reset} style={{ color: '#c9a84c', marginTop: '1rem', cursor: 'pointer' }}>
        Try again
      </button>
    </div>
  );
}
