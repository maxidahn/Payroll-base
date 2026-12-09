/** Finish local logout even when the server is unavailable or the session was revoked. */
export async function finishSignOut(
  remoteSignOut: () => Promise<unknown>,
  clearLocalSession: () => Promise<void>,
  timeoutMs = 4000,
): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      remoteSignOut(),
      new Promise<void>((resolve) => { timer = setTimeout(resolve, timeoutMs); }),
    ]);
  } catch {
    // A missing/revoked session must not keep this device signed in.
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    await clearLocalSession();
  }
}