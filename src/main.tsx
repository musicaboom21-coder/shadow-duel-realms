import { Component, StrictMode, Suspense, lazy, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import Intro from './Intro.tsx'

const App = lazy(() => import('./App.tsx'))

class StartupBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }
  static getDerivedStateFromError(error: Error) { return { error } }
  render() {
    if (this.state.error) return <main style={{padding:24,color:'#fff',background:'#181820',minHeight:'100vh'}}>
      <h1>No se pudo abrir la historia</h1>
      <p>Este es el error que impide mostrarla:</p>
      <pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{this.state.error.message}</pre>
      <button onClick={() => window.location.reload()}>Volver a intentar</button>
    </main>
    return this.props.children
  }
}

const showIntroOnly = new URLSearchParams(window.location.search).get('intro') === '1'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StartupBoundary>
      {showIntroOnly
        ? <Intro />
        : <><Suspense fallback={<main style={{minHeight:'100vh',background:'#090b12'}} />}><App /></Suspense><Intro /></>}
    </StartupBoundary>
  </StrictMode>,
)
