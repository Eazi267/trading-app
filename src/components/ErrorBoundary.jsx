import { Component } from 'react'

// Catches a crash (or a failed page download after a new deploy) so the
// person sees a friendly screen with a reload button instead of a white page.
export default class ErrorBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { /* hook for an error-reporting service later */ }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div style={{ minHeight: '60vh', display: 'grid', placeItems: 'center', padding: 24, textAlign: 'center' }}>
        <div>
          <h2 style={{ marginBottom: 8 }}>Something went wrong</h2>
          <p style={{ color: 'var(--text-muted)', marginBottom: 16 }}>Reload the page to continue. Your data is safe.</p>
          <button type="button" className="btn-primary" onClick={() => window.location.reload()}>Reload</button>
        </div>
      </div>
    )
  }
}
