import { useState } from 'react'
import ChartComponent from './Chart'
import './App.css'

function App() {
  const [interval, setInterval] = useState('15m')
  const [symbol] = useState('XAUUSD')

  const timeframes = ['5m', '15m', '1h', '4h']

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
        <div className="status-badge">
          <span className="dot pulse"></span>
          Live Market Data
        </div>
      </header>
      
      <main className="main-content">
        <div className="chart-wrapper">
          <ChartComponent symbol={symbol} interval={interval} />
        </div>
        
        <div className="ai-panel">
          <h2>AI Analysis Panel</h2>
          <p>This is where the local LLM predictions, support/resistance analysis, and automated trade signals will appear.</p>
          <div className="terminal-mockup">
            <code>&gt; Analyzing {symbol} on {interval} timeframe...</code>
            <br />
            <code>&gt; Waiting for market context...</code>
          </div>
        </div>
      </main>
    </div>
  )
}

export default App
