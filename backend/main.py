import asyncio
import json
import random
import yfinance as yf
import pandas as pd
import pandas_ta as ta
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from mcp_client import LocalLLMMCPClient

app = FastAPI()
mcp_client = LocalLLMMCPClient()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def fetch_historical_data(symbol: str, interval: str):
    print(f"Fetching data for {symbol} at {interval} interval...")
    
    # Yahoo Finance API limitations on periods based on interval
    if interval == "1m":
        period = "7d"
    elif interval in ["5m", "15m", "30m", "90m"]:
        period = "60d"
    elif interval == "1h":
        period = "730d"
    else:
        # Default for larger timeframes (like 1d, 1wk)
        period = "max"

    # For XAUUSD, the Yahoo Finance ticker is GC=F (Gold Futures)
    ticker = "GC=F" if symbol == "XAUUSD" else symbol

    df = yf.download(tickers=ticker, period=period, interval=interval, progress=False)
    
    if df.empty:
        return []

    if isinstance(df.columns, pd.MultiIndex):
        df.columns = df.columns.droplevel(1)
        
    df.reset_index(inplace=True)
    
    # Calculate indicators using pandas-ta
    # We use close prices for all of these
    df.ta.ema(length=20, append=True)
    df.ta.rsi(length=14, append=True)
    df.ta.macd(fast=12, slow=26, signal=9, append=True)

    date_col = 'Datetime' if 'Datetime' in df.columns else 'Date'
    
    candles = []
    for _, row in df.iterrows():
        dt = row[date_col]
        time_sec = int(dt.timestamp())
        
        if pd.isna(row['Open']) or pd.isna(row['Close']):
            continue
            
        candle = {
            "time": time_sec,
            "open": float(row['Open']),
            "high": float(row['High']),
            "low": float(row['Low']),
            "close": float(row['Close'])
        }

        # Safely add indicators if they exist and are not NaN
        if 'EMA_20' in row and not pd.isna(row['EMA_20']):
            candle['ema20'] = float(row['EMA_20'])
        if 'RSI_14' in row and not pd.isna(row['RSI_14']):
            candle['rsi14'] = float(row['RSI_14'])
        if 'MACD_12_26_9' in row and not pd.isna(row['MACD_12_26_9']):
            candle['macd'] = float(row['MACD_12_26_9'])
        if 'MACDs_12_26_9' in row and not pd.isna(row['MACDs_12_26_9']):
            candle['macd_signal'] = float(row['MACDs_12_26_9'])
        if 'MACDh_12_26_9' in row and not pd.isna(row['MACDh_12_26_9']):
            candle['macd_hist'] = float(row['MACDh_12_26_9'])

        candles.append(candle)
        
    return candles

def _fetch_news_sync(symbol: str):
    ticker = "GC=F" if symbol == "XAUUSD" else symbol
    news = yf.Ticker(ticker).news
    return [{"title": n.get("title", ""), "publisher": n.get("publisher", "")} for n in news[:5]]

async def fetch_news(symbol: str):
    print(f"Fetching news for {symbol}...")
    try:
        # yfinance performs synchronous network requests, so offload to a thread to avoid blocking the event loop
        return await asyncio.to_thread(_fetch_news_sync, symbol)
    except Exception as e:
        print(f"Failed to fetch news: {e}")
        return []

@app.get("/")
def read_root():
    return {"message": "AI Forex Analyzer Backend is running."}

@app.websocket("/ws/market-data")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    print("Client connected to market data stream")
    
    active_task = None
    ws_lock = asyncio.Lock()

    async def safe_send(data: dict):
        async with ws_lock:
            await websocket.send_text(json.dumps(data))

    async def run_ai_analysis(symbol: str, interval: str, history_candles: list, news_data: list):
        drawings = await mcp_client.analyze_market_data(
            symbol,
            interval,
            history_candles,
            news_data,
            safe_send
        )
        if drawings:
            await safe_send({
                "type": "drawings",
                "data": drawings
            })

    ai_task = None
    
    async def stream_data(symbol: str, interval: str):
        nonlocal ai_task
        try:
            # Fetch data and news concurrently
            fetch_data_task = asyncio.to_thread(fetch_historical_data, symbol, interval)
            fetch_news_task = fetch_news(symbol)

            candles, news_data = await asyncio.gather(fetch_data_task, fetch_news_task)
            
            if not candles:
                print("No data fetched.")
                return
                
            # Split data
            history_candles = candles[:-10]
            live_candles = candles[-10:]
            
            print(f"Sending {len(history_candles)} historical candles for {symbol} ({interval})...")
            
            await safe_send({
                "type": "historical",
                "data": history_candles
            })
            
            # Start LLM analysis as a concurrent background task
            if candles:
                ai_task = asyncio.create_task(run_ai_analysis(symbol, interval, history_candles, news_data))
                
            # Simulate live market from existing data
            for candle in live_candles:
                await asyncio.sleep(0.5) 
                await safe_send({
                    "type": "candle",
                    "data": candle
                })
                
            # Keep generating infinite mock candles to simulate an ongoing live market
            last_candle = live_candles[-1] if live_candles else history_candles[-1]
            current_price = last_candle["close"]
            current_candle_start_time = last_candle["time"]
            mock_candle = last_candle.copy()
            
            # Map interval to seconds
            interval_map = {"1m": 60, "5m": 300, "15m": 900, "30m": 1800, "1h": 3600, "4h": 14400, "1d": 86400}
            interval_secs = interval_map.get(interval, 900)
            
            import time
            # Start simulated clock at the time of the last known candle, or now if we want to catch up instantly
            simulated_clock = max(int(time.time()), current_candle_start_time)
            
            while True:
                await asyncio.sleep(1) # Update every 1 real second
                simulated_clock += 1   # Advance simulated time
                
                # Check if we crossed into the next timeframe interval
                if simulated_clock >= current_candle_start_time + interval_secs:
                    current_candle_start_time += interval_secs
                    mock_candle = {
                        "time": current_candle_start_time,
                        "open": current_price,
                        "high": current_price,
                        "low": current_price,
                        "close": current_price
                    }
                
                # Add micro-volatility (price tick)
                volatility = current_price * 0.00002 
                current_price += random.uniform(-volatility, volatility)
                
                # Update current candle highs/lows/close
                mock_candle["close"] = round(current_price, 5)
                mock_candle["high"] = max(mock_candle["high"], mock_candle["close"])
                mock_candle["low"] = min(mock_candle["low"], mock_candle["close"])
                
                time_remaining = (current_candle_start_time + interval_secs) - simulated_clock
                
                await safe_send({
                    "type": "candle",
                    "data": mock_candle,
                    "time_remaining": time_remaining
                })
                
        except asyncio.CancelledError:
            print(f"Stream for {symbol} ({interval}) cancelled.")
            if ai_task and not ai_task.done():
                ai_task.cancel()
            raise
        except Exception as e:
            print(f"Stream error: {e}")
            if ai_task and not ai_task.done():
                ai_task.cancel()

    try:
        while True:
            # Wait for the frontend to send a configuration command
            data = await websocket.receive_text()
            message = json.loads(data)
            
            if message.get("type") == "config":
                symbol = message.get("symbol", "XAUUSD")
                interval = message.get("interval", "15m")
                
                # If there is already a stream running, cancel it
                if active_task and not active_task.done():
                    active_task.cancel()
                    
                # Start a new stream with the requested config
                active_task = asyncio.create_task(stream_data(symbol, interval))
                
    except WebSocketDisconnect:
        print("Client disconnected")
        if active_task and not active_task.done():
            active_task.cancel()
        if ai_task and not ai_task.done():
            ai_task.cancel()
