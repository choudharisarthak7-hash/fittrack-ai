import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export class ThreeErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.warn('[3D Viewport Error Caught by ErrorBoundary]:', error, errorInfo);
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="relative w-full h-80 sm:h-96 bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 flex flex-col items-center justify-center p-6 text-center">
          <div className="w-12 h-12 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center mb-3">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h4 className="text-base font-extrabold text-white">3D Model Asset Unavailable</h4>
          <p className="text-xs text-slate-400 max-w-sm mt-1 mb-4">
            Custom GLB asset could not be loaded or parsed. Falling back to built-in anatomical 3D guide.
          </p>
          <button
            onClick={this.handleRetry}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs border border-slate-700 transition flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Reload 3D Viewport</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
