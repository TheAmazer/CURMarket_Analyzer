# Gemini / AI Context

This file serves as the permanent memory and architectural guideline for any AI agents interacting with the `AI-Forex-Analyiser` workspace. 

## Project Overview
This project is a real-time Forex/Commodity charting application built with the intention of allowing an autonomous AI to analyze price action and draw technical analysis (Support/Resistance, markers) directly onto the user's screen.

## Architecture
*   **Frontend (`/frontend`):** React, TypeScript, Vite. 
    *   **Charting Library:** `lightweight-charts` (Version 5+). *Note: The API for v5 uses `chart.addSeries(CandlestickSeries, {...})` instead of the deprecated `addCandlestickSeries()`.*
    *   **Design Philosophy:** Strictly mimic the UI and UX of TradingView. Dark mode by default (`#131722`), full-screen borderless charts, and minimal UI elements.
*   **Backend (`/backend`):** Python, FastAPI.
    *   **Data Source:** `yfinance`.
    *   **Communication:** WebSockets. The backend must stream `historical` (bulk) arrays first, followed by continuous individual `candle` JSON objects.
    *   **Timeframe Logic:** The backend strictly controls the "simulated clock" and only issues new candles when the selected timeframe interval (e.g., 3600 seconds for 1h) has fully elapsed.

## Core Mandates for AI Edits
1.  **Do Not Break The Loop:** The WebSocket connection logic is sensitive. Ensure that any updates to the backend streaming logic do not create infinite blocking loops without an `await asyncio.sleep()`.
2.  **Typesafety First:** The frontend utilizes strict TypeScript. Ensure all new WebSocket payload shapes are properly typed via interfaces in the React components before utilizing the data.
3.  **Visual Consistency:** Any new UI elements (toolbars, sidebars, context menus) must match the dark `#1e222d` / `#131722` aesthetic defined in `App.css`. Avoid pure black or pure white backgrounds.

## Roadmap & Next Steps
Refer to `docs/features.md` to see where the project currently stands. 

**Recently Completed:**
* Integrated `yfinance` for real historical data.
* Implemented accurate TradingView timeframe simulation (ticks vs. new candles).
* Replicated the TradingView fullscreen UI, color palette, and live chart legend.
* Implemented the first iteration of AI drawing (Support/Resistance price lines via WebSocket).

**Immediate Next Milestone:**
* **Live AI Analysis Panel:** Bring back the right-side panel as a collapsible drawer and begin streaming mock (or real) LLM thought processes from the backend as it "analyzes" the chart data.
* **Local LLM Integration:** Begin replacing the mock S/R calculations with actual analysis from a local LLM or MCP server.
