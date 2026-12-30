export type Faehigkeit = 'ja' | 'unsicher' | 'nein';

/** Kann dieses Gerät per Kamera messen? `unsicher` heißt: Seite ohne HTTPS geöffnet. */
export async function kameramessung(): Promise<Faehigkeit> {
  if (!window.isSecureContext) return 'unsicher';
  try {
    return (await navigator.xr?.isSessionSupported('immersive-ar')) ? 'ja' : 'nein';
  } catch {
    return 'nein';
  }
}
