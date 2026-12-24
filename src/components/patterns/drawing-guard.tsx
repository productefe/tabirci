import { Component, type ReactNode } from 'react';

type DrawingGuardProps = { children: ReactNode; fallback: ReactNode };

/** Decorative drawings may fail (Skia, GPU); the names and numbers around them must not. */
export class DrawingGuard extends Component<DrawingGuardProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    console.warn('patterns drawing', error.message);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
