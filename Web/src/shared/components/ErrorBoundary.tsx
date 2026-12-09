import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{children: React.ReactNode}, State> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = {hasError: false, message: ''};
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FAF9FC] p-6">
          <div className="max-w-md w-full luxury-card rounded-3xl overflow-hidden">
            <div className="h-[4px] w-full pastel-ribbon" />
            <div className="p-6">
              <h2 className="text-base font-bold text-slate-900">Something went wrong</h2>
              <p className="mt-2 text-xs text-slate-600 break-words">{this.state.message}</p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="mt-5 min-h-[38px] px-4 py-2 rounded-2xl bg-[#E11D48] text-white text-[13px] font-semibold hover:bg-[#BE123C] transition-colors"
              >
                Reload Page
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
