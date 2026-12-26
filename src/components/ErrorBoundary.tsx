import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Button } from './ui/Button';
import { Card } from './ui/Card';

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
    let displayMessage = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(displayMessage) as { error?: string; path?: string };
      if (parsed && typeof parsed.error === 'string') {
        displayMessage = parsed.error;
      }
    } catch {
      // Plain error message
    }
    return { hasError: true, message: displayMessage };
  }

  componentDidCatch(error: Error): void {
    console.error('Orbyte ErrorBoundary caught:', error.message);
  }

  handleReset = (): void => {
    this.setState({ hasError: false, message: '' });
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      let isId = false;
      try {
        isId = window.localStorage.getItem('orbyte-language-preference') === 'id';
      } catch {
        // Ignore storage errors
      }
      return (
        <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] p-6">
          <Card variant="default" padding="lg" className="max-w-md w-full space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-[10px] border-2 border-[#25232b] bg-[#ff6b9a] text-[#25232b]">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h1 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  {isId ? 'Terjadi kesalahan' : 'Something went wrong'}
                </h1>
                <p className="text-xs text-[var(--text-muted)]">
                  {isId
                    ? 'Orbyte mengalami kesalahan ruang kerja.'
                    : 'Orbyte encountered a workspace error.'}
                </p>
              </div>
            </div>
            <p className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3 font-mono text-xs text-[var(--text-secondary)] break-words">
              {this.state.message}
            </p>
            <div className="flex items-center justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={this.handleReset}>
                {isId ? 'Coba Lagi' : 'Try Again'}
              </Button>
              <Button variant="primary" size="sm" onClick={() => window.location.reload()}>
                <RotateCcw className="h-3.5 w-3.5" />
                {isId ? 'Muat Ulang' : 'Reload'}
              </Button>
            </div>
          </Card>
        </div>
      );
    }

    return this.props.children;
  }
}
