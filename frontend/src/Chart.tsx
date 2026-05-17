import { useEffect, useRef, useState } from 'react';
import { createChart, ColorType, CandlestickSeries, LineSeries, HistogramSeries } from 'lightweight-charts';
import type { IChartApi, ISeriesApi, Time, IPriceLine } from 'lightweight-charts';

interface CandleData {
    time: Time;
    open: number;
    high: number;
    low: number;
    close: number;
    ema20?: number;
    rsi14?: number;
    macd?: number;
    macd_signal?: number;
    macd_hist?: number;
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
    const rsiContainerRef = useRef<HTMLDivElement>(null);
    const macdContainerRef = useRef<HTMLDivElement>(null);

    const chartRef = useRef<IChartApi | null>(null);
    const rsiChartRef = useRef<IChartApi | null>(null);
    const macdChartRef = useRef<IChartApi | null>(null);

    const candlestickSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
    const emaSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
    const rsiSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
    const macdSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
    const macdSignalSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
    const macdHistSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);

    const wsRef = useRef<WebSocket | null>(null);
    const priceLinesRef = useRef<IPriceLine[]>([]);
    
    const [timeRemaining, setTimeRemaining] = useState<string>('--:--');
    const [currentPrice, setCurrentPrice] = useState<number | null>(null);

    // Initialize Charts
    useEffect(() => {
        if (!chartContainerRef.current || !rsiContainerRef.current || !macdContainerRef.current) return;

        const chartOptions = {
            layout: { background: { type: ColorType.Solid, color: '#131722' }, textColor: '#d1d4dc' },
            grid: { vertLines: { color: '#1e222d' }, horzLines: { color: '#1e222d' } },
            crosshair: { mode: 0 },
            timeScale: { timeVisible: true, secondsVisible: false },
        };

        // Main Chart
        const chart = createChart(chartContainerRef.current, {
            ...chartOptions,
            width: chartContainerRef.current.clientWidth,
            height: chartContainerRef.current.clientHeight,
        });
        chartRef.current = chart;
        
        const candlestickSeries = chart.addSeries(CandlestickSeries, {
            upColor: '#089981', downColor: '#f23645', borderVisible: false, wickUpColor: '#089981', wickDownColor: '#f23645',
        });
        candlestickSeriesRef.current = candlestickSeries;

        const emaSeries = chart.addSeries(LineSeries, {
            color: '#2962ff', lineWidth: 2, crosshairMarkerVisible: false, priceLineVisible: false
        });
        emaSeriesRef.current = emaSeries;

        // RSI Chart
        const rsiChart = createChart(rsiContainerRef.current, {
            ...chartOptions,
            width: rsiContainerRef.current.clientWidth,
            height: rsiContainerRef.current.clientHeight,
        });
        rsiChartRef.current = rsiChart;
        const rsiSeries = rsiChart.addSeries(LineSeries, { color: '#b22833', lineWidth: 2, priceLineVisible: false });
        rsiSeriesRef.current = rsiSeries;

        // MACD Chart
        const macdChart = createChart(macdContainerRef.current, {
            ...chartOptions,
            width: macdContainerRef.current.clientWidth,
            height: macdContainerRef.current.clientHeight,
        });
        macdChartRef.current = macdChart;
        const macdSeries = macdChart.addSeries(LineSeries, { color: '#2962ff', lineWidth: 2, priceLineVisible: false });
        const macdSignalSeries = macdChart.addSeries(LineSeries, { color: '#ff6d00', lineWidth: 2, priceLineVisible: false });
        const macdHistSeries = macdChart.addSeries(HistogramSeries, { color: '#26a69a', priceLineVisible: false });

        macdSeriesRef.current = macdSeries;
        macdSignalSeriesRef.current = macdSignalSeries;
        macdHistSeriesRef.current = macdHistSeries;

        // Sync TimeScales
        chart.timeScale().subscribeVisibleLogicalRangeChange(timeRange => {
            if (timeRange) {
                rsiChart.timeScale().setVisibleLogicalRange(timeRange);
                macdChart.timeScale().setVisibleLogicalRange(timeRange);
            }
        });

        const handleResize = () => {
            if (chartContainerRef.current && chartRef.current) {
                chartRef.current.applyOptions({ width: chartContainerRef.current.clientWidth, height: chartContainerRef.current.clientHeight });
            }
            if (rsiContainerRef.current && rsiChartRef.current) {
                rsiChartRef.current.applyOptions({ width: rsiContainerRef.current.clientWidth, height: rsiContainerRef.current.clientHeight });
            }
            if (macdContainerRef.current && macdChartRef.current) {
                macdChartRef.current.applyOptions({ width: macdContainerRef.current.clientWidth, height: macdContainerRef.current.clientHeight });
            }
        };

        window.addEventListener('resize', handleResize);

        return () => {
            window.removeEventListener('resize', handleResize);
            chart.remove();
            rsiChart.remove();
            macdChart.remove();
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
                    emaSeriesRef.current?.setData([]);
                    rsiSeriesRef.current?.setData([]);
                    macdSeriesRef.current?.setData([]);
                    macdSignalSeriesRef.current?.setData([]);
                    macdHistSeriesRef.current?.setData([]);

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
                const data: CandleData[] = message.data;
                candlestickSeriesRef.current.setData(data);

                emaSeriesRef.current?.setData(data.filter(d => d.ema20 !== undefined).map(d => ({time: d.time, value: d.ema20!})));
                rsiSeriesRef.current?.setData(data.filter(d => d.rsi14 !== undefined).map(d => ({time: d.time, value: d.rsi14!})));
                macdSeriesRef.current?.setData(data.filter(d => d.macd !== undefined).map(d => ({time: d.time, value: d.macd!})));
                macdSignalSeriesRef.current?.setData(data.filter(d => d.macd_signal !== undefined).map(d => ({time: d.time, value: d.macd_signal!})));
                macdHistSeriesRef.current?.setData(data.filter(d => d.macd_hist !== undefined).map(d => ({
                    time: d.time,
                    value: d.macd_hist!,
                    color: d.macd_hist! > 0 ? '#26a69a' : '#ef5350'
                })));

                const lastCandle = data[data.length - 1];
                if (lastCandle) setCurrentPrice(lastCandle.close);
            } else if (message.type === 'candle' && candlestickSeriesRef.current) {
                const data: CandleData = message.data;
                candlestickSeriesRef.current.update(data);

                if (data.ema20 !== undefined) emaSeriesRef.current?.update({time: data.time, value: data.ema20});
                if (data.rsi14 !== undefined) rsiSeriesRef.current?.update({time: data.time, value: data.rsi14});
                if (data.macd !== undefined) macdSeriesRef.current?.update({time: data.time, value: data.macd});
                if (data.macd_signal !== undefined) macdSignalSeriesRef.current?.update({time: data.time, value: data.macd_signal});
                if (data.macd_hist !== undefined) macdHistSeriesRef.current?.update({
                    time: data.time,
                    value: data.macd_hist,
                    color: data.macd_hist > 0 ? '#26a69a' : '#ef5350'
                });

                setCurrentPrice(data.close);
                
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
        <div style={{ position: 'relative', width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
            <div style={{ position: 'relative', flex: '1', minHeight: '60%' }}>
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
                <div ref={chartContainerRef} style={{ width: '100%', height: '100%', overflow: 'hidden' }} />
            </div>

            <div style={{ position: 'relative', height: '20%', borderTop: '1px solid #2a2e39' }}>
                <div style={{ position: 'absolute', top: '4px', left: '12px', zIndex: 10, fontSize: '0.75rem', color: '#b22833', fontWeight: 600 }}>RSI (14)</div>
                <div ref={rsiContainerRef} style={{ width: '100%', height: '100%', overflow: 'hidden' }} />
            </div>

            <div style={{ position: 'relative', height: '20%', borderTop: '1px solid #2a2e39' }}>
                <div style={{ position: 'absolute', top: '4px', left: '12px', zIndex: 10, fontSize: '0.75rem', color: '#2962ff', fontWeight: 600 }}>MACD (12, 26, 9)</div>
                <div ref={macdContainerRef} style={{ width: '100%', height: '100%', overflow: 'hidden' }} />
            </div>
        </div>
    );
};

export default ChartComponent;
