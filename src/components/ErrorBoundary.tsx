import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error.message };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught application error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      let parsedDetail = this.state.errorMessage;
      try {
        const obj = JSON.parse(this.state.errorMessage);
        if (obj && typeof obj.error === 'string') {
          parsedDetail = `${obj.error} (${obj.operationType || 'operación'} en ${obj.path || 'colección'})`;
        }
      } catch {
        // Keep original message
      }

      return (
        <div className="min-h-screen bg-epm-canvas epm-festive-bg text-epm-ink flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-epm-border rounded-xl p-8">
            <div className="flex items-center gap-3 text-epm-accent mb-4">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h1 className="text-xl font-semibold">Error de conexión o permisos</h1>
            </div>
            <p className="text-sm text-epm-muted leading-relaxed mb-4">
              No pudimos completar la operación solicitada. Verifica tu sesión e intenta recargar la vista.
            </p>
            <div className="bg-epm-canvas border border-epm-border rounded-lg p-3 text-xs font-mono text-epm-muted break-all mb-6">
              {parsedDetail}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 bg-epm-accent text-white text-sm font-medium rounded-lg hover:bg-epm-accent-hover transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Recargar plataforma
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
