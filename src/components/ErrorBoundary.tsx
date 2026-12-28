import { Component, type ReactNode } from "react";

/** Replaces a blank page with a recovery screen if rendering or a lazy chunk fails. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="crash" role="alert">
        <h1>Something went wrong</h1>
        <p>The dashboard could not be displayed. A new version may have been published.</p>
        <button type="button" className="button primary" onClick={() => window.location.assign(window.location.pathname)}>
          Reload dashboard
        </button>
      </div>
    );
  }
}
