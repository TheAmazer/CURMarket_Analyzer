import { useEffect, useRef, useState } from 'react';
import { createChart, ColorType, CandlestickSeries } from 'lightweight-charts';
import type { IChartApi, ISeriesApi, Time, IPriceLine } from 'lightweight-charts';

interface CandleData {
    time: Time;
    open: number;
    high: number;
    low: number;
    close: number;
}

interface DrawingData {
    type: 'horizontal_line';
    price: number;
    color: string;
    label: string;
}

export interface AIThoughtData {
    type: 'ai_thought';
    content: string;
}

interface ChartComponentProps {
    symbol: string;
    interval: string;
    onAiThought?: (data: string) => void;
}

const ChartComponent = ({ symbol, interval, onAiThought }: ChartComponentProps) => {
    const chartContainerRef = useRef<HTMLDivElement>(null);
    const chartRef = useRef<IChartApi | null>(null);
    const candlestickSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
    const wsRef = useRef<WebSocket | null>(null);
    const priceLinesRef = useRef<IPriceLine[]>([]);
    
    const [timeRemaining, setTimeRemaining] = useState<string>('--:--');
    const [currentPrice, setCurrentPrice] = useState<number | null>(null);

    // Initialize Chart
    useEffect(() => {
        if (!chartContainerRef.current) return;

        const chart = createChart(chartContainerRef.current, {
            layout: {
                background: { type: ColorType.Solid, color: '#131722' },
                textColor: '#d1d4dc',
            },
            grid: {
                vertLines: { color: '#1e222d' },
                horzLines: { color: '#1e222d' },
            },
            width: chartContainerRef.current.clientWidth,
            height: chartContainerRef.current.clientHeight,
            crosshair: {
                mode: 0,
            },
            timeScale: {
                timeVisible: true,
                secondsVisible: false,
            },
        });

        chartRef.current = chart;
        
        const candlestickSeries = chart.addSeries(CandlestickSeries, {
            upColor: '#089981',
            downColor: '#f23645',
            borderVisible: false,
            wickUpColor: '#089981',
            wickDownColor: '#f23645',
        });
        
        candlestickSeriesRef.current = candlestickSeries;

        const handleResize = () => {
            if (chartContainerRef.current && chartRef.current) {
                chartRef.current.applyOptions({
                    width: chartContainerRef.current.clientWidth,
                    height: chartContainerRef.current.clientHeight,
                });
            }
        };

        window.addEventListener('resize', handleResize);

        return () => {
            window.removeEventListener('resize', handleResize);
            chart.remove();
        };
    }, []); // Only run once on mount

    // Handle WebSocket Connection and Config Changes
    useEffect(() => {
        if (!wsRef.current || wsRef.current.readyState === WebSocket.CLOSED) {
            wsRef.current = new WebSocket('ws://localhost:8000/ws/market-data');
        }

        const ws = wsRef.current;

        const sendConfig = () => {
            if (ws.readyState === WebSocket.OPEN) {
                // Clear existing data when switching timeframe/symbol
                if (candlestickSeriesRef.current) {
                    candlestickSeriesRef.current.setData([]);
                    // Clear existing drawings
                    priceLinesRef.current.forEach(line => candlestickSeriesRef.current?.removePriceLine(line));
                    priceLinesRef.current = [];
                }
                setTimeRemaining('--:--');
                setCurrentPrice(null);
                
                ws.send(JSON.stringify({
                    type: "config",
                    symbol: symbol,
                    interval: interval
                }));
            }
        };

        ws.onopen = () => {
            console.log('Connected to AI Forex Data Stream');
            sendConfig();
        };

        ws.onmessage = (event) => {
            const message = JSON.parse(event.data);
            if (message.type === 'historical' && candlestickSeriesRef.current) {
                candlestickSeriesRef.current.setData(message.data as CandleData[]);
                const lastCandle = message.data[message.data.length - 1];
                if (lastCandle) setCurrentPrice(lastCandle.close);
            } else if (message.type === 'candle' && candlestickSeriesRef.current) {
                candlestickSeriesRef.current.update(message.data as CandleData);
                setCurrentPrice(message.data.close);
                
                if (message.time_remaining !== undefined) {
                    const tr = message.time_remaining;
                    const h = Math.floor(tr / 3600);
                    const m = Math.floor((tr % 3600) / 60);
                    const s = tr % 60;
                    
                    let timeStr = '';
                    if (h > 0) timeStr += `${h.toString().padStart(2, '0')}:`;
                    timeStr += `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
                    setTimeRemaining(timeStr);
                }
            } else if (message.type === 'drawings' && candlestickSeriesRef.current) {
                // Clear existing drawings first
                priceLinesRef.current.forEach(line => candlestickSeriesRef.current?.removePriceLine(line));
                priceLinesRef.current = [];
                
                // Add new drawings
                const drawings: DrawingData[] = message.data;
                drawings.forEach(drawing => {
                    if (drawing.type === 'horizontal_line') {
                        const line = candlestickSeriesRef.current!.createPriceLine({
                            price: drawing.price,
                            color: drawing.color,
                            lineWidth: 2,
                            lineStyle: 2, // Dashed
                            axisLabelVisible: true,
                            title: drawing.label,
                        });
                        priceLinesRef.current.push(line);
                    }
                });
            } else if (message.type === 'ai_thought') {
                if (onAiThought) {
                    onAiThought(message.content);
                }
            }
        };

        ws.onerror = (error) => {
            console.error('WebSocket Error:', error);
        };

        // If the socket is already open, send config immediately (handles dependency changes)
        if (ws.readyState === WebSocket.OPEN) {
            sendConfig();
        }

        return () => {
            ws.onmessage = null; 
        };
    }, [symbol, interval, onAiThought]); // Re-run when symbol, interval, or callbacks change

    return (
        <div style={{ position: 'relative', width: '100%', height: '100%' }}>
            <div className="chart-legend">
                <div className="legend-title">
                    {symbol} <span style={{fontSize: '0.85rem', color: '#787b86', fontWeight: 'normal'}}>{interval}</span>
                </div>
                <div className="legend-countdown">
                    <span style={{ color: '#d1d4dc' }}>
                        {currentPrice?.toFixed(2)}
                    </span>
                    &nbsp; • &nbsp;
                    {timeRemaining} to close
                </div>
            </div>
            <div 
                ref={chartContainerRef} 
                style={{ width: '100%', height: '100%', overflow: 'hidden' }}
            />
        </div>
    );
};

export default ChartComponent;
