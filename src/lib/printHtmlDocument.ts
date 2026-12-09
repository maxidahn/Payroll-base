export const printHtmlDocument = (html: string, targetWindow?: Window | null) => {
  if (targetWindow) {
    targetWindow.document.open();
    targetWindow.document.write(html);
    targetWindow.document.close();
    window.setTimeout(() => {
      try {
        targetWindow.focus();
        targetWindow.print();
      } catch {
        // The caller handles browser-specific print failures.
      }
    }, 400);
    return;
  }

  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.position = 'fixed';
  frame.style.width = '1px';
  frame.style.height = '1px';
  frame.style.right = '0';
  frame.style.bottom = '0';
  frame.style.border = '0';
  frame.style.opacity = '0';

  const cleanup = () => window.setTimeout(() => frame.remove(), 1000);
  frame.onload = () => {
    const frameWindow = frame.contentWindow;
    if (!frameWindow) {
      cleanup();
      return;
    }
    window.setTimeout(() => {
      frameWindow.focus();
      frameWindow.print();
      cleanup();
    }, 250);
  };

  document.body.appendChild(frame);
  frame.srcdoc = html;
};