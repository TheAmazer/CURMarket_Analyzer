# AI Forex Analyzer Features

## Current Features
*   **Decoupled Architecture:** 
    *   **Frontend:** React (Vite + TypeScript).
    *   **Backend:** Python (FastAPI + WebSockets).
*   **TradingView UI Clone:** Edge-to-edge, full-screen charting interface using `lightweight-charts`. Includes TradingView specific color palettes (e.g. background `#131722`, up-candle `#089981`, down-candle `#f23645`).
*   **Real Historical Data:** Integrates with `yfinance` to pull max available historical data for selected pairs (defaulting to Gold/XAUUSD `GC=F`).
*   **Live Market Simulation:** 
    *   Smoothly simulates real-time price ticks (micro-volatility).
    *   Strictly respects timeframe boundaries (e.g., a 1h candle only prints after 1 hour of simulated time has passed, matching TradingView logic).
    *   Calculates and streams real-time "Time Remaining to Close" data for the current candle.
*   **Timeframe Selection:** Top toolbar allowing dynamic switching between `5m`, `15m`, `1h`, and `4h` intervals.
*   **Live Chart Legend:** Displays the symbol, timeframe, live active price, and a real-time countdown to the next candle overlaid on the chart.
*   **AI Chart Control (Basic):** The backend calculates simple technical analysis (Support and Resistance based on highest highs and lowest lows) and sends structured JSON commands over WebSocket. The frontend renders these as dashed horizontal `IPriceLine` markers directly on the chart.

## Future Features
*   **Live AI Analysis Panel:** A collapsible/dockable sidebar where the AI streams its thought process (e.g., "Identified liquidity sweep...", "Drawing support line at 5120...").
*   **Local LLM Integration:** Hook the Python backend into local models (like Ollama) using MCP servers to process historical price data securely and privately.
*   **Automated Trading Capabilities:** Integrate with broker APIs (e.g. OANDA, Interactive Brokers, CCXT) to execute live trades based on AI analysis.
*   **Advanced Indicators:** Allow the AI to apply technical indicators (EMA, RSI, MACD, Volume Profiles) to the chart.
*   **News & Fundamental Integration:** Feed the AI live economic calendars and news headlines to correlate with the price action.
