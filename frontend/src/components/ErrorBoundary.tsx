import React from 'react';
import { ArrowCounterClockwise, WarningCircle } from '@phosphor-icons/react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected rendering error',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('[MandiSaathi] Caught UI boundary error:', error);
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback !== undefined) {
        return this.props.fallback;
      }

      return (
        <div
          role="alert"
          className="rounded-2xl border border-line bg-surface p-6 text-center space-y-3 shadow-subtle my-4"
        >
          <div className="w-10 h-10 rounded-full bg-saffron-soft text-saffron-ink mx-auto flex items-center justify-center">
            <WarningCircle weight="duotone" className="w-5 h-5" />
          </div>
          <h2 className="font-display font-bold text-base text-ink">
            Something went wrong displaying this view
          </h2>
          <p className="text-xs text-ink-muted max-w-md mx-auto">
            {this.state.errorMessage}
          </p>
          <button
            type="button"
            onClick={this.handleReset}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-canopy text-white text-xs font-semibold cursor-pointer hover:brightness-110 transition-all"
          >
            <ArrowCounterClockwise weight="bold" className="w-3.5 h-3.5" />
            <span>Retry View</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
