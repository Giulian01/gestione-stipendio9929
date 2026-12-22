/** Colpetto quando qualcosa è stato salvato. iPhone e computer non lo prevedono: lì non succede nulla. */
export function tapFeedback(): void {
  try {
    navigator.vibrate?.(12);
  } catch {
    // Vibrazione non disponibile
  }
}
