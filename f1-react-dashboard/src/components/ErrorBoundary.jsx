import { Component } from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, message: '' }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error.' }
  }

  componentDidCatch(error) {
    console.error('UI ErrorBoundary caught:', error)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="panel" style={{ padding: 36, textAlign: 'center', marginTop: 12 }}>
          <AlertTriangle size={28} color="#f5a623" style={{ marginBottom: 10 }} />
          <h3 style={{ marginBottom: 6 }}>View failed to render</h3>
          <p style={{ color: 'var(--text-secondary)', marginBottom: 16, fontSize: 13 }}>
            {this.state.message}
          </p>
          <button
            className="btn btn-secondary"
            onClick={() => this.setState({ hasError: false, message: '' })}
          >
            <RefreshCw size={14} /> Recover View
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
