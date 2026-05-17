import { useState, useRef, useEffect } from 'react'
import ChartComponent from './Chart'
import './App.css'

function App() {
  const [interval, setInterval] = useState('15m')
  const [symbol] = useState('XAUUSD')
  const [isAiPanelOpen, setIsAiPanelOpen] = useState(true)
  const [aiThoughts, setAiThoughts] = useState<string>('')
  const terminalEndRef = useRef<HTMLDivElement>(null)

  const timeframes = ['5m', '15m', '1h', '4h']

  const handleAiThought = (content: string) => {
    setAiThoughts(prev => prev + content)
  }

  // Use a state update driven by the symbol/interval change directly during render
  // This avoids cascading renders caused by useEffect
  const [prevSymbol, setPrevSymbol] = useState(symbol);
  const [prevInterval, setPrevInterval] = useState(interval);

  if (symbol !== prevSymbol || interval !== prevInterval) {
    setPrevSymbol(symbol);
    setPrevInterval(interval);
    setAiThoughts('');
  }

  useEffect(() => {
    if (terminalEndRef.current) {
      terminalEndRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [aiThoughts])

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="header-left">
          <h1>AI Forex Analyzer</h1>
          <div className="toolbar">
            <div className="symbol-selector">
              <span>{symbol}</span>
            </div>
            <div className="interval-selector">
              {timeframes.map((tf) => (
                <button
                  key={tf}
                  className={`toolbar-btn ${interval === tf ? 'active' : ''}`}
                  onClick={() => setInterval(tf)}
                >
                  {tf}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div style={{display: 'flex', alignItems: 'center', gap: '16px'}}>
          <div className="status-badge">
            <span className="dot pulse"></span>
            Live Market Data
          </div>
          <button
            className="panel-toggle-btn"
            onClick={() => setIsAiPanelOpen(!isAiPanelOpen)}
          >
            {isAiPanelOpen ? 'Hide AI' : 'Show AI'}
          </button>
        </div>
      </header>
      
      <main className="main-content">
        <div className="chart-wrapper">
          <ChartComponent symbol={symbol} interval={interval} onAiThought={handleAiThought} />
        </div>
        
        <div className={`ai-panel ${isAiPanelOpen ? '' : 'collapsed'}`}>
          <div className="ai-panel-header">
            <span>Live AI Analysis</span>
          </div>
          <div className="ai-panel-content">
            <p style={{marginTop: 0, marginBottom: '8px', color: '#787b86'}}>
              Real-time processing from local model
            </p>
            <div className="terminal-mockup">
              <code>&gt; Analyzing {symbol} on {interval} timeframe...</code>
              <br />
              <code>&gt; Waiting for market context...</code>
              <br />
              {aiThoughts && <code>{aiThoughts}</code>}
              <div ref={terminalEndRef} />
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}

export default App
