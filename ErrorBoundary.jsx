import React from 'react';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Something went wrong.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="container not-found">
          <h1>Something went wrong</h1>
          <p>Unable to load this section safely. Please refresh the page and try again.</p>
          <button
            type="button"
            className="button button-dark"
            onClick={() => window.location.reload()}
          >
            Reload page
          </button>
        </main>
      );
    }
    return this.props.children;
  }
}
