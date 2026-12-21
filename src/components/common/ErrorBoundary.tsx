import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/** Catches render errors so a fault never leaves the user staring at a blank page. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[memoirium] Unhandled render error', error, info.componentStack);
  }

  override render(): ReactNode {
    if (this.state.error) {
      return (
        this.props.fallback ?? (
          <div role="alert" className="grid min-h-full place-items-center p-8 text-center">
            <div>
              <p className="font-display text-2xl text-gold-400">The ink has run.</p>
              <p className="mt-2 font-body text-parchment-300">
                Something went wrong. Your entries are safe on this device — please reload the page.
              </p>
            </div>
          </div>
        )
      );
    }
    return this.props.children;
  }
}
