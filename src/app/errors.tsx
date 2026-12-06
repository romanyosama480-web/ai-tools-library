import React from 'react';

/* The last line of defence against a blank page.
   A render error used to leave #root empty and the person staring at nothing. Now the
   shell catches it, says what happened in Arabic, and offers a way out that keeps what
   was already saved on the device. */

type State = { failed: boolean; detail: string };

export class ErrorBoundary extends React.Component<{ children: React.ReactNode; lang?: 'ar' | 'en' }, State> {
  state: State = { failed: false, detail: '' };

  static getDerivedStateFromError(error: unknown): State {
    return { failed: true, detail: String((error as { message?: string })?.message || error || '') };
  }

  componentDidCatch(error: unknown, info: { componentStack?: string | null }) {
    // Kept in the console for debugging; never shown to a visitor as an SDK string.
    console.error('render-failed', error, info?.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const ar = (this.props.lang || 'ar') === 'ar';
    return (
      <div className="boot-screen" data-testid="crash-screen">
        <div className="boot-card">
          <div className="boot-mark" aria-hidden="true">EAI</div>
          <p className="boot-title">{ar ? 'حصلت مشكلة في الصفحة دي' : 'Something went wrong on this page'}</p>
          <p className="boot-note">
            {ar
              ? 'قايمتك وإعداداتك محفوظة على الجهاز ومش اتأثرت. جرّب تفتح الصفحة تاني، ولو المشكلة رجعت افتح الصفحة الرئيسية.'
              : 'Your list and settings are saved on this device and were not affected. Try the page again, or go back to the home page.'}
          </p>
          <div className="boot-actions">
            <button
              type="button"
              className="file-button"
              onClick={() => {
                this.setState({ failed: false, detail: '' });
                window.location.reload();
              }}
            >
              {ar ? 'إعادة تحميل' : 'Reload'}
            </button>
            <a className="file-button is-compact" href="#/" onClick={() => this.setState({ failed: false, detail: '' })}>
              {ar ? 'الصفحة الرئيسية' : 'Home page'}
            </a>
          </div>
        </div>
      </div>
    );
  }
}

/** Unhandled promise rejections used to vanish silently; now the person is told once. */
export function GlobalErrorToast({ lang }: { lang: 'ar' | 'en' }) {
  const [text, setText] = React.useState('');
  React.useEffect(() => {
    const on = (e: PromiseRejectionEvent) => {
      const msg = String((e.reason as { message?: string })?.message || '');
      // A cancelled fetch or a closed popup is not worth a message.
      if (/AbortError|popup-closed|cancelled-popup/i.test(msg)) return;
      setText(
        lang === 'ar'
          ? 'فيه طلب ما كمّلش. البيانات اللي عملتها محفوظة، وجرّب الزرار تاني.'
          : 'A request did not finish. What you did is saved; try the button again.',
      );
      setTimeout(() => setText(''), 8000);
    };
    window.addEventListener('unhandledrejection', on);
    return () => window.removeEventListener('unhandledrejection', on);
  }, [lang]);
  React.useEffect(() => {
    const root = document.documentElement;
    if (!text) return;
    root.classList.add('has-toast');
    return () => root.classList.remove('has-toast');
  }, [text]);
  if (!text) return null;
  return (
    <div className="net-toast" role="alert" data-testid="error-toast">
      {text}
    </div>
  );
}
