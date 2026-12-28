import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  override render() {
    if (this.state.hasError) {
      let readable = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string };
        if (parsed?.error) readable = parsed.error;
      } catch {
        // Keep raw message
      }

      return (
        <div className="min-h-screen bg-[#F6F6F7] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E4E4E7] rounded-xl p-8">
            <h1 className="text-xl font-semibold text-[#111317] mb-2">
              Unable to load workspace
            </h1>
            <p className="text-sm text-[#52525B] mb-6 leading-relaxed">
              {readable}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-medium rounded-lg transition-colors"
            >
              Reload application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
