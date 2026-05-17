import json
import httpx
import asyncio

class LocalLLMMCPClient:
    def __init__(self, model_url: str = "http://localhost:11434/api/generate", model_name: str = "llama3"):
        self.model_url = model_url
        self.model_name = model_name

    async def analyze_market_data(self, symbol: str, interval: str, candles: list, news_data: list, websocket_send_callback):
        """
        Takes historical price data and news, passes it to the local LLM, and streams the thought process back.
        Returns a JSON structure for Support/Resistance lines once analysis is complete.
        """
        # Take a subset to avoid blowing up context window
        recent_candles = candles[-50:]

        prompt = f"""
        You are an expert Forex technical analyst.
        Analyze the following recent {symbol} ({interval}) price data. The data includes OHLC values as well as technical indicators (EMA20, RSI14, MACD).
        Additionally, consider the recent news headlines to inform your fundamental analysis.

        Recent News Headlines:
        {json.dumps(news_data)}

        Data (latest 50 candles with indicators):
        {json.dumps(recent_candles)}

        First, write out your thought process (e.g. identify highs, lows, trends).
        Then, at the very end of your response, output a strict JSON array of support and resistance lines in this exact format:
        [
          {{"type": "horizontal_line", "price": 1900.5, "color": "#f23645", "label": "Resistance (AI)"}},
          {{"type": "horizontal_line", "price": 1880.0, "color": "#089981", "label": "Support (AI)"}}
        ]
        """

        try:
            async with httpx.AsyncClient() as client:
                async with client.stream(
                    "POST",
                    self.model_url,
                    json={
                        "model": self.model_name,
                        "prompt": prompt,
                        "stream": True
                    },
                    timeout=30.0
                ) as response:

                    # Check if the server is actually reachable/responding properly
                    if response.status_code != 200:
                        raise Exception(f"LLM API returned status {response.status_code}")

                    full_response = ""
                    async for line in response.aiter_lines():
                        if not line:
                            continue
                        try:
                            chunk = json.loads(line)
                            if "response" in chunk:
                                text_chunk = chunk["response"]
                                full_response += text_chunk
                                # Stream the thought to the frontend via the provided callback
                                await websocket_send_callback({
                                    "type": "ai_thought",
                                    "content": text_chunk
                                })
                        except json.JSONDecodeError:
                            continue

                    # Try to parse JSON from the end of the full_response
                    try:
                        # Very simple heuristic: find the last bracketed array
                        start_idx = full_response.rfind('[')
                        end_idx = full_response.rfind(']')
                        if start_idx != -1 and end_idx != -1 and end_idx > start_idx:
                            json_str = full_response[start_idx:end_idx+1]
                            drawings = json.loads(json_str)
                            return drawings
                    except Exception as e:
                        print(f"Failed to extract JSON from LLM response: {e}")

        except Exception as e:
            print(f"LLM Connection failed or timed out: {e}. Falling back to mock data.")
            # Graceful fallback logic
            await websocket_send_callback({
                "type": "ai_thought",
                "content": "\n[System]: Local LLM unreachable. Falling back to simple heuristic analysis...\n"
            })
            await asyncio.sleep(1)
            await websocket_send_callback({
                "type": "ai_thought",
                "content": "Scanning recent highs and lows...\n"
            })
            await asyncio.sleep(1)

            max_high = max(c["high"] for c in recent_candles)
            min_low = min(c["low"] for c in recent_candles)

            await websocket_send_callback({
                "type": "ai_thought",
                "content": f"Identified resistance at {max_high} and support at {min_low}.\n"
            })

            return [
                {
                    "type": "horizontal_line",
                    "price": max_high,
                    "color": "#f23645",
                    "label": "Resistance (AI Fallback)"
                },
                {
                    "type": "horizontal_line",
                    "price": min_low,
                    "color": "#089981",
                    "label": "Support (AI Fallback)"
                }
            ]

        return []
