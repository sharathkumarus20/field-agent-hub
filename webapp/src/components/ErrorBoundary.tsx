import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

// App-wide error boundary so a render error in one page never blanks the whole
// app. Shows a recoverable message; surfaces details in development.
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // eslint-disable-next-line no-console
    console.error("Render error:", error, info.componentStack);
  }

  handleReset = () => {
    this.setState({ error: null });
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    const isDev = import.meta.env.DEV;
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-background p-6">
        <div className="max-w-lg w-full rounded-lg border bg-card p-6 text-card-foreground shadow-sm">
          <h1 className="text-lg font-semibold">Something went wrong</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            An unexpected error occurred while rendering this page.
          </p>
          {isDev ? (
            <pre
              className="mt-4 max-h-64 overflow-auto rounded-md bg-muted p-3 text-xs text-destructive whitespace-pre-wrap"
              data-testid="text-error-detail"
            >
              {error.message}
              {"\n\n"}
              {error.stack}
            </pre>
          ) : null}
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90"
              data-testid="button-error-retry"
            >
              Try again
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.href = import.meta.env.BASE_URL;
              }}
              className="inline-flex h-9 items-center rounded-md border px-4 text-sm font-medium hover:bg-muted"
              data-testid="button-error-home"
            >
              Go home
            </button>
          </div>
        </div>
      </div>
    );
  }
}
