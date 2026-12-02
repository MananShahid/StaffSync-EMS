import React from "react";

// A render error in any page would otherwise unmount the whole tree and leave a
// blank page. This keeps the shell and offers a way back.
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("[UI] render failed:", error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div className="spinner-wrap" style={{ flexDirection: "column", gap: 12, padding: 24, textAlign: "center" }}>
        <h2 style={{ margin: 0 }}>Something went wrong on this screen</h2>
        <p className="muted small" style={{ maxWidth: 460 }}>
          The rest of the app is still running. Reload the page to try again — your data has not been changed.
        </p>
        <div className="flex" style={{ gap: 8 }}>
          <button className="btn btn-primary" onClick={() => window.location.reload()}>
            Reload page
          </button>
          <a className="btn btn-outline" href="/app">
            Back to dashboard
          </a>
        </div>
      </div>
    );
  }
}
