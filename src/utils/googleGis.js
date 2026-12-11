let initializedClientId = '';
let activeCredentialCallback = null;

/**
 * Safely initialize Google Identity Services once per clientId and render a fresh button
 * into `container`. Re-calling google.accounts.id.initialize across SPA transitions crashes
 * Google's credential_button_library, so we keep a single global callback router.
 */
export function mountGoogleButton({
  container,
  clientId,
  text = 'signin_with',
  size = 'large',
  shape = 'pill',
  theme = 'outline',
  minWidth = 240,
  maxWidth = 360,
  onCredential,
}) {
  if (!container || !clientId) return () => {};

  activeCredentialCallback = onCredential;

  let disposed = false;
  let rafId = null;
  let pollId = null;

  const renderIntoContainer = () => {
    if (disposed || !container || !container.isConnected) return;
    const gsi = window.google?.accounts?.id;
    if (!gsi) return;

    if (initializedClientId !== clientId) {
      gsi.initialize({
        client_id: clientId,
        callback: (res) => activeCredentialCallback?.(res),
        auto_select: false,
        cancel_on_tap_outside: true,
      });
      initializedClientId = clientId;
    }

    rafId = window.requestAnimationFrame(() => {
      if (disposed || !container || !container.isConnected) return;
      try {
        const measured = Math.round(container.clientWidth || 300);
        const width = Math.min(maxWidth, Math.max(minWidth, measured));
        const host = document.createElement('div');
        host.className = 'flex justify-center w-full';
        container.replaceChildren(host);
        gsi.renderButton(host, {
          theme,
          size,
          width,
          text,
          shape,
        });
      } catch (err) {
        console.warn('Google Identity button render notice:', err);
      }
    });
  };

  if (window.google?.accounts?.id) {
    renderIntoContainer();
  } else {
    pollId = window.setInterval(() => {
      if (window.google?.accounts?.id) {
        window.clearInterval(pollId);
        pollId = null;
        renderIntoContainer();
      }
    }, 200);
  }

  return () => {
    disposed = true;
    if (pollId !== null) {
      window.clearInterval(pollId);
      pollId = null;
    }
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (container && container.isConnected) {
      container.replaceChildren();
    }
  };
}
