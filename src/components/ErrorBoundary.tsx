import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: React.ReactNode;
  resetKey?: string | number;
  inline?: boolean;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error.message || 'Erreur inattendue' };
  }

  componentDidUpdate(prevProps: Props) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  render() {
    if (this.state.hasError) {
      let friendlyMsg = this.state.errorMessage;
      try {
        const parsed = JSON.parse(this.state.errorMessage) as { error?: string; path?: string };
        if (parsed.error) {
          friendlyMsg = `${parsed.error}${parsed.path ? ` (${parsed.path})` : ''}`;
        }
      } catch {
        // Not JSON
      }

      return (
        <div
          className={
            this.props.inline
              ? 'py-10 px-4 flex items-center justify-center'
              : 'min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6'
          }
        >
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-3 text-red-700 dark:text-red-400">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 className="text-lg font-semibold">Interruption de l&apos;application</h2>
            </div>
            <p className="text-sm text-slate-700 dark:text-slate-300 break-words">
              {friendlyMsg}
            </p>
            <button
              type="button"
              onClick={() => {
                if (this.props.inline) {
                  this.setState({ hasError: false, errorMessage: '' });
                } else {
                  window.location.reload();
                }
              }}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold text-sm px-4 py-2.5"
            >
              <RotateCcw className="w-4 h-4" />
              {this.props.inline ? 'Réessayer l’affichage' : 'Recharger le comptoir'}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
