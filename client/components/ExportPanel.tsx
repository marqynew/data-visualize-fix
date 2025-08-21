import { useState, useMemo, useRef } from "react";
import { AppState, ExportSettings } from "@shared/types";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Switch } from "./ui/switch";
import { Label } from "./ui/label";
import { FileText, Download, Image as ImageIcon, FileSpreadsheet, CheckCircle, AlertCircle, Upload } from "lucide-react";
import { cn } from "@/lib/utils";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import { BarChart, Bar, LineChart, Line, ScatterChart, Scatter, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";

interface ExportPanelProps {
  appState: AppState;
  setAppState: (updater: (prev: AppState) => AppState) => void;
}

const EXPORT_FORMATS = [
  { id: 'pdf', name: 'PDF Document', icon: FileText, description: 'Portable document with chart and data' },
  { id: 'xlsx', name: 'Excel Spreadsheet', icon: FileSpreadsheet, description: 'Spreadsheet with raw data' },
  { id: 'csv', name: 'CSV File', icon: FileText, description: 'Comma-separated values' },
] as const;

// Custom tooltip components for chart preview in export
const CustomTooltip = ({ active, payload, label, xColumn, yColumn }: any) => {
  if (active && payload && payload.length) {
    const value = payload[0].value;
    const formattedValue = typeof value === 'number' ? value.toLocaleString() : value;

    return (
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-3 shadow-lg max-w-xs">
        <p className="font-medium text-gray-900 dark:text-gray-100 mb-1">
          <span className="text-blue-600 dark:text-blue-400">{xColumn || 'Category'}:</span>{' '}
          <span className="break-words">{label || 'Unknown'}</span>
        </p>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          <span className="text-green-600 dark:text-green-400">{yColumn || 'Value'}:</span>{' '}
          <span className="font-medium">{formattedValue}</span>
        </p>
      </div>
    );
  }
  return null;
};

const CustomScatterTooltip = ({ active, payload, xColumn, yColumn }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    const xValue = data[xColumn];
    const yValue = data[yColumn];

    const formattedXValue = typeof xValue === 'number' ? xValue.toLocaleString() : xValue;
    const formattedYValue = typeof yValue === 'number' ? yValue.toLocaleString() : yValue;

    return (
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-3 shadow-lg max-w-xs">
        <p className="font-medium text-gray-900 dark:text-gray-100 mb-1">
          <span className="text-blue-600 dark:text-blue-400">{xColumn || 'X-Axis'}:</span>{' '}
          <span className="break-words">{formattedXValue || 'Unknown'}</span>
        </p>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          <span className="text-green-600 dark:text-green-400">{yColumn || 'Y-Axis'}:</span>{' '}
          <span className="font-medium">{formattedYValue}</span>
        </p>
      </div>
    );
  }
  return null;
};

const CustomPieTooltip = ({ active, payload, xColumn, yColumn }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    const name = data[xColumn] || 'Unknown';
    const value = data[yColumn];
    const formattedValue = typeof value === 'number' ? value.toLocaleString() : value;

    return (
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-3 shadow-lg max-w-xs">
        <p className="font-medium text-gray-900 dark:text-gray-100 mb-1">
          <span className="text-blue-600 dark:text-blue-400">{xColumn || 'Category'}:</span>{' '}
          <span className="break-words">{name}</span>
        </p>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          <span className="text-green-600 dark:text-green-400">{yColumn || 'Value'}:</span>{' '}
          <span className="font-medium">{formattedValue}</span>
        </p>
      </div>
    );
  }
  return null;
};

export default function ExportPanel({ appState, setAppState }: ExportPanelProps) {
  const [isExporting, setIsExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [exportMessage, setExportMessage] = useState('');
  const exportChartRef = useRef<HTMLDivElement | null>(null);

  const { dataSet, chartConfig, exportSettings } = appState;

  if (!dataSet) return null;

  // Process chart data for preview (same logic as ChartBuilder)
  const processedData = useMemo(() => {
    if (!chartConfig.xColumn || !chartConfig.yColumn) return [];

    // Keep track of original order from the data
    const orderedKeys: string[] = [];
    const grouped: Record<string, any> = {};

    dataSet.rows.forEach((row, index) => {
      const xVal = String(row[chartConfig.xColumn] || 'Unknown');
      const yVal = Number(row[chartConfig.yColumn]) || 0;

      if (!grouped[xVal]) {
        grouped[xVal] = {
          [chartConfig.xColumn]: xVal,
          values: [],
          firstAppearance: index // Track original order
        };
        orderedKeys.push(xVal);
      }
      grouped[xVal].values.push(yVal);
    });

    // Create aggregated data while maintaining original order
    let aggregatedData = orderedKeys.map(key => {
      const group = grouped[key];
      let aggregatedValue: number;

      switch (chartConfig.aggregation) {
        case 'sum':
          aggregatedValue = group.values.reduce((sum: number, val: number) => sum + val, 0);
          break;
        case 'average':
          aggregatedValue = group.values.reduce((sum: number, val: number) => sum + val, 0) / group.values.length;
          break;
        case 'count':
          aggregatedValue = group.values.length;
          break;
        default:
          aggregatedValue = group.values.reduce((sum: number, val: number) => sum + val, 0);
      }

      return {
        [chartConfig.xColumn]: group[chartConfig.xColumn],
        [chartConfig.yColumn]: Math.round(aggregatedValue * 100) / 100,
        _originalOrder: group.firstAppearance
      };
    }).filter(item => item[chartConfig.yColumn] !== 0); // Filter out zero values

    // Handle too many data points on X-axis (limit to 50 for better readability)
    if (aggregatedData.length > 50) {
      // Take first 50 items in original order (not by value)
      aggregatedData = aggregatedData.slice(0, 50);
    }

    // Keep original table order (don't sort by value)
    return aggregatedData.sort((a, b) => a._originalOrder - b._originalOrder).map(item => {
      // Remove the helper property
      const { _originalOrder, ...cleanItem } = item;
      return cleanItem;
    });
  }, [dataSet.rows, chartConfig]);

  // Chart preview component
  const ChartPreview = () => {
    if (!chartConfig.xColumn || !chartConfig.yColumn || processedData.length === 0) {
      return (
        <div className="h-64 flex items-center justify-center text-muted-foreground">
          <div className="text-center">
            <p>No chart configured for export</p>
            <p className="text-sm">Please configure a chart first</p>
          </div>
        </div>
      );
    }

    const commonProps = {
      data: processedData,
      margin: { top: 20, right: 30, left: 20, bottom: 20 },
    };

    switch (chartConfig.type) {
      case 'bar':
        return (
          <ResponsiveContainer width="100%" height={300}>
            <BarChart {...commonProps}>
              {chartConfig.showGrid && <CartesianGrid strokeDasharray="3 3" />}
              <XAxis dataKey={chartConfig.xColumn} />
              <YAxis />
              <Tooltip
                content={<CustomTooltip xColumn={chartConfig.xColumn} yColumn={chartConfig.yColumn} />}
              />
              {chartConfig.showLegend && <Legend />}
              <Bar dataKey={chartConfig.yColumn} fill={chartConfig.colors[0]} />
            </BarChart>
          </ResponsiveContainer>
        );

      case 'line':
        return (
          <ResponsiveContainer width="100%" height={300}>
            <LineChart {...commonProps}>
              {chartConfig.showGrid && <CartesianGrid strokeDasharray="3 3" />}
              <XAxis dataKey={chartConfig.xColumn} />
              <YAxis />
              <Tooltip
                content={<CustomTooltip xColumn={chartConfig.xColumn} yColumn={chartConfig.yColumn} />}
              />
              {chartConfig.showLegend && <Legend />}
              <Line
                type="monotone"
                dataKey={chartConfig.yColumn}
                stroke={chartConfig.colors[0]}
                strokeWidth={2}
                dot={{ fill: chartConfig.colors[0] }}
              />
            </LineChart>
          </ResponsiveContainer>
        );

      case 'scatter':
        return (
          <ResponsiveContainer width="100%" height={300}>
            <ScatterChart {...commonProps}>
              {chartConfig.showGrid && <CartesianGrid strokeDasharray="3 3" />}
              <XAxis dataKey={chartConfig.xColumn} />
              <YAxis dataKey={chartConfig.yColumn} />
              <Tooltip
                content={<CustomScatterTooltip xColumn={chartConfig.xColumn} yColumn={chartConfig.yColumn} />}
              />
              {chartConfig.showLegend && <Legend />}
              <Scatter
                dataKey={chartConfig.yColumn}
                fill={chartConfig.colors[0]}
              />
            </ScatterChart>
          </ResponsiveContainer>
        );

      case 'pie':
        return (
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={processedData}
                dataKey={chartConfig.yColumn}
                nameKey={chartConfig.xColumn}
                cx="50%"
                cy="50%"
                outerRadius={100}
                label
              >
                {processedData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={chartConfig.colors[index % chartConfig.colors.length]} />
                ))}
              </Pie>
              <Tooltip
                content={<CustomPieTooltip xColumn={chartConfig.xColumn} yColumn={chartConfig.yColumn} />}
              />
              {chartConfig.showLegend && <Legend />}
            </PieChart>
          </ResponsiveContainer>
        );

      default:
        return null;
    }
  };

  // Hidden fixed-size chart rendered offscreen specifically for reliable export capture
  const ChartExportTarget = () => {
    if (!chartConfig.xColumn || !chartConfig.yColumn || processedData.length === 0) return null;

    const width = 1000;
    const height = 500;
    const commonProps = { data: processedData, width, height, margin: { top: 20, right: 30, left: 20, bottom: 20 } } as any;

    switch (chartConfig.type) {
      case 'bar':
        return (
          <BarChart {...commonProps}>
            {chartConfig.showGrid && <CartesianGrid strokeDasharray="3 3" />}
            <XAxis dataKey={chartConfig.xColumn} />
            <YAxis />
            <Tooltip content={<CustomTooltip xColumn={chartConfig.xColumn} yColumn={chartConfig.yColumn} />} />
            {chartConfig.showLegend && <Legend />}
            <Bar dataKey={chartConfig.yColumn} fill={chartConfig.colors[0]} />
          </BarChart>
        );
      case 'line':
        return (
          <LineChart {...commonProps}>
            {chartConfig.showGrid && <CartesianGrid strokeDasharray="3 3" />}
            <XAxis dataKey={chartConfig.xColumn} />
            <YAxis />
            <Tooltip content={<CustomTooltip xColumn={chartConfig.xColumn} yColumn={chartConfig.yColumn} />} />
            {chartConfig.showLegend && <Legend />}
            <Line type="monotone" dataKey={chartConfig.yColumn} stroke={chartConfig.colors[0]} strokeWidth={2} dot={{ fill: chartConfig.colors[0] }} />
          </LineChart>
        );
      case 'scatter':
        return (
          <ScatterChart {...commonProps}>
            {chartConfig.showGrid && <CartesianGrid strokeDasharray="3 3" />}
            <XAxis dataKey={chartConfig.xColumn} />
            <YAxis dataKey={chartConfig.yColumn} />
            <Tooltip content={<CustomScatterTooltip xColumn={chartConfig.xColumn} yColumn={chartConfig.yColumn} />} />
            {chartConfig.showLegend && <Legend />}
            <Scatter dataKey={chartConfig.yColumn} fill={chartConfig.colors[0]} />
          </ScatterChart>
        );
      case 'pie':
        return (
          <PieChart width={width} height={height}>
            <Pie data={processedData} dataKey={chartConfig.yColumn} nameKey={chartConfig.xColumn} cx={width / 2} cy={height / 2} outerRadius={Math.min(width, height) / 3} label>
              {processedData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={chartConfig.colors[index % chartConfig.colors.length]} />
              ))}
            </Pie>
            <Tooltip content={<CustomPieTooltip xColumn={chartConfig.xColumn} yColumn={chartConfig.yColumn} />} />
            {chartConfig.showLegend && <Legend />}
          </PieChart>
        );
      default:
        return null;
    }
  };

  const updateExportSettings = (updates: Partial<ExportSettings>) => {
    setAppState(prev => ({
      ...prev,
      exportSettings: { ...prev.exportSettings, ...updates },
    }));
  };

  const svgToPngDataUrl = async (svg: SVGElement, width: number, height: number, scale: number): Promise<string> => {
    const cloned = svg.cloneNode(true) as SVGElement;
    cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    // Ensure explicit dimensions for reliable rendering
    const targetW = Math.max(1, Math.floor(width * scale));
    const targetH = Math.max(1, Math.floor(height * scale));
    cloned.setAttribute('width', String(targetW));
    cloned.setAttribute('height', String(targetH));
    if (!cloned.getAttribute('viewBox')) {
      cloned.setAttribute('viewBox', `0 0 ${Math.max(1, Math.floor(width))} ${Math.max(1, Math.floor(height))}`);
    }
    const serialized = new XMLSerializer().serializeToString(cloned);
    const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    try {
      const image = new window.Image();
      image.crossOrigin = 'anonymous';
      await new Promise((resolve, reject) => {
        image.onload = resolve as any;
        image.onerror = reject as any;
        image.src = url;
      });
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Failed to get canvas context');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/png', 1.0);
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  // Fallback: use canvg to render SVG to canvas when available (handles complex SVG reliably)
  const svgToPngWithCanvg = async (svg: SVGElement, width: number, height: number, scale: number): Promise<string | null> => {
    try {
      const { Canvg } = await import('canvg');
      const serialized = new XMLSerializer().serializeToString(svg);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(width * scale));
      canvas.height = Math.max(1, Math.floor(height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const canvg = Canvg.fromString(ctx as unknown as CanvasRenderingContext2D, serialized, { ignoreMouse: true, ignoreAnimation: true });
      await canvg.render();
      return canvas.toDataURL('image/png', 1.0);
    } catch (e) {
      return null;
    }
  };

  const renderChartFallbackToCanvas = (width: number, height: number): string | null => {
    try {
      if (!chartConfig.xColumn || !chartConfig.yColumn) return null;
      const limited = processedData && processedData.length > 0 ? processedData.slice(0, 50) : [];
      if (limited.length === 0) return null;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      // Background
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      // Paddings
      const pad = { top: 30, right: 30, bottom: 50, left: 60 };
      const plotW = width - pad.left - pad.right;
      const plotH = height - pad.top - pad.bottom;
      // Axis
      ctx.strokeStyle = '#333';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.left, pad.top);
      ctx.lineTo(pad.left, pad.top + plotH);
      ctx.lineTo(pad.left + plotW, pad.top + plotH);
      ctx.stroke();
      // Scales
      const yValues = limited.map((d: any) => Number(d[chartConfig.yColumn]));
      const xValues = limited.map((d: any) => String(d[chartConfig.xColumn]));
      const yMax = Math.max(1, Math.max(...yValues));
      const toY = (v: number) => pad.top + plotH - (v / yMax) * plotH;
      const color = chartConfig.colors[0] || '#3B82F6';
      ctx.fillStyle = color;
      ctx.strokeStyle = color;
      switch (chartConfig.type) {
        case 'bar': {
          const barGap = 4;
          const barW = Math.max(1, Math.floor((plotW - barGap * Math.max(0, xValues.length - 1)) / Math.max(1, xValues.length)));
          xValues.forEach((x, i) => {
            const val = yValues[i];
            const xPos = pad.left + i * (barW + barGap);
            const yPos = toY(val);
            ctx.fillRect(xPos, yPos, barW, pad.top + plotH - yPos);
          });
          break; }
        case 'line': {
          ctx.beginPath();
          xValues.forEach((x, i) => {
            const val = yValues[i];
            const xPos = pad.left + (i / Math.max(1, xValues.length - 1)) * plotW;
            const yPos = toY(val);
            if (i === 0) ctx.moveTo(xPos, yPos); else ctx.lineTo(xPos, yPos);
          });
          ctx.stroke();
          break; }
        case 'pie': {
          const sum = yValues.reduce((a, b) => a + b, 0) || 1;
          const cx = pad.left + plotW / 2;
          const cy = pad.top + plotH / 2;
          const r = Math.min(plotW, plotH) / 3;
          let start = 0;
          for (let i = 0; i < yValues.length; i++) {
            const val = yValues[i];
            const frac = val / sum;
            const end = start + frac * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.fillStyle = chartConfig.colors[i % chartConfig.colors.length] || color;
            ctx.arc(cx, cy, r, start, end);
            ctx.closePath();
            ctx.fill();
            start = end;
          }
          break; }
        default: {
          return null; }
      }
      return canvas.toDataURL('image/png', 1.0);
    } catch {
      return null;
    }
  };

  const exportToPDF = async () => {
    try {
      // Validate required data before starting
      if (!dataSet || !dataSet.rows || dataSet.rows.length === 0) {
        throw new Error('No data available for export');
      }

      const pdf = new jsPDF({
        orientation: exportSettings.pageLayout,
        unit: 'mm',
        format: 'a4',
      });

      let yPosition = 20;

      // Add title with safe fallback
      pdf.setFontSize(20);
      const title = chartConfig.title || 'Chart Export';
      pdf.text(title, 20, yPosition);
      yPosition += 15;

      // Add metadata with null checks
      pdf.setFontSize(10);
      pdf.text(`Generated from: ${dataSet.fileName || 'Unknown file'}`, 20, yPosition);
      yPosition += 5;
      pdf.text(`Date: ${new Date().toLocaleDateString()}`, 20, yPosition);
      yPosition += 10;
      pdf.text(`Chart Type: ${(chartConfig.type || 'unknown').toUpperCase()}`, 20, yPosition);
      yPosition += 5;

      if (chartConfig.xColumn && chartConfig.yColumn) {
        pdf.text(`Data: ${chartConfig.aggregation} of ${chartConfig.yColumn} by ${chartConfig.xColumn}`, 20, yPosition);
      } else {
        pdf.text('Data: Chart configuration incomplete', 20, yPosition);
      }
      yPosition += 15;

      // Add chart if enabled
      if (exportSettings.includeChart) {
        try {
          // Navigate to chart page first if we're not already there
          const currentPath = window.location.hash || window.location.pathname;
          let chartElement: Element | null = null;

          // If we're on export page, we need to look for chart in a different way
          if (currentPath.includes('export') || currentPath === '/') {
            // Try to find chart in memory or switch to chart page temporarily
            console.log('Looking for chart on current page...');
          }

          // Enhanced selectors targeting the preview chart in export panel (prefer fixed export target)
          const chartSelectors = [
            '#export-chart-target svg',
            '.export-chart-preview .recharts-wrapper svg',
            '.export-chart-preview .recharts-wrapper',
            '.export-chart-preview .recharts-responsive-container',
            '.chart-container .recharts-wrapper svg',
            '.chart-container .recharts-wrapper',
            '.recharts-wrapper svg',
            '.recharts-wrapper',
            '.recharts-responsive-container svg',
            '.recharts-responsive-container',
            '[class*="recharts-wrapper"]',
            '[class*="recharts-responsive-container"]'
          ];

          // Try each selector
          const explicitTargetEl = exportChartRef.current as unknown as Element | null;
          if (explicitTargetEl && (explicitTargetEl as HTMLElement).clientWidth > 0 && (explicitTargetEl as HTMLElement).clientHeight > 0) {
            chartElement = explicitTargetEl;
          } else {
            for (const selector of chartSelectors) {
              try {
                const elements = document.querySelectorAll(selector);
                for (const element of elements) {
                  const el = element as HTMLElement;
                  const w = el.clientWidth || el.getBoundingClientRect().width;
                  const h = el.clientHeight || el.getBoundingClientRect().height;
                  if (el && w > 0 && h > 0) {
                    chartElement = el;
                    console.log(`Found chart with selector: ${selector}`);
                    break;
                  }
                }
                if (chartElement) break;
              } catch (e) {
                continue;
              }
            }
            // If not found by query, fallback to explicit target even if offscreen
            if (!chartElement && explicitTargetEl) {
              chartElement = explicitTargetEl;
            }
          }

          if (chartElement && chartElement.clientWidth > 0 && chartElement.clientHeight > 0) {
            // Wait longer for chart to be fully rendered and animations to complete
            await new Promise(resolve => setTimeout(resolve, 2000));

            try {
              // Find the best capture element - prioritize the export chart preview
              let captureElement: Element;
              const explicitTarget = document.getElementById('export-chart-target') || undefined;
              const exportPreview = explicitTarget || exportChartRef.current || chartElement.closest('.export-chart-preview');
              if (exportPreview) {
                captureElement = exportPreview;
              } else {
                captureElement = chartElement.closest('.chart-container') ||
                               chartElement.closest('.recharts-wrapper') ||
                               chartElement;
              }

              console.log('Attempting to capture element:', captureElement);

              // Ensure DOM/layout flush before capture
              await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

              // Determine scale from quality for sharper output
              const scaleMap: Record<string, number> = { low: 1, medium: 2, high: 3 };
              const scale = scaleMap[exportSettings.quality] ?? 2;
              // Prefer direct SVG serialization if possible (most reliable for Recharts)
              let imgData: string | null = null;
              const innerSvgDirect = (captureElement as HTMLElement).querySelector('svg');
              if (innerSvgDirect) {
                const r = innerSvgDirect.getBoundingClientRect();
                let svgW = r.width || Number(innerSvgDirect.getAttribute('width')) || 800;
                let svgH = r.height || Number(innerSvgDirect.getAttribute('height')) || 300;
                const viewBox = innerSvgDirect.getAttribute('viewBox');
                if ((!svgW || !svgH) && viewBox) {
                  const parts = viewBox.split(/\s+/).map(Number);
                  if (parts.length === 4) { svgW = parts[2]; svgH = parts[3]; }
                }
                try {
                  imgData = await svgToPngDataUrl(innerSvgDirect as SVGElement, svgW, svgH, scale);
                } catch {}
                // Try canvg if direct SVG serialization fails
                if (!imgData) {
                  imgData = await svgToPngWithCanvg(innerSvgDirect as SVGElement, svgW, svgH, scale);
                }
              }

              // If SVG path didn't work, try html2canvas on container
              if (!imgData) {
                try {
                  const bounds = (captureElement as HTMLElement).getBoundingClientRect();
                  const targetWidth = Math.max(1, Math.floor(bounds.width || (captureElement as HTMLElement).clientWidth || 800));
                  const targetHeight = Math.max(1, Math.floor(bounds.height || (captureElement as HTMLElement).clientHeight || 320));

                  const canvas = await html2canvas(captureElement as HTMLElement, {
                    backgroundColor: '#ffffff',
                    scale,
                    useCORS: true,
                    allowTaint: true,
                    logging: false,
                    foreignObjectRendering: false,
                    removeContainer: true,
                    width: targetWidth,
                    height: targetHeight,
                    windowWidth: Math.max(targetWidth, window.innerWidth),
                    windowHeight: Math.max(targetHeight, window.innerHeight),
                  });

                  if (canvas && canvas.width > 1 && canvas.height > 1) {
                    imgData = canvas.toDataURL('image/png', 1.0);
                  }
                } catch (e) {
                  // keep going to other fallbacks
                }

                // Final attempt: try inner SVG again if present
                if (!imgData && innerSvgDirect) {
                  try {
                    const r2 = innerSvgDirect.getBoundingClientRect();
                    const w2 = r2.width || 800; const h2 = r2.height || 300;
                    imgData = await svgToPngDataUrl(innerSvgDirect as SVGElement, w2, h2, scale);
                  } catch {}
                }
              }

              // Absolute last fallback: draw a simple chart to canvas (no labels), then embed
              if (!imgData) {
                imgData = renderChartFallbackToCanvas(1000 * scale, 500 * scale);
              }

              // Check if image actually contains data
              if (imgData && imgData !== 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==') {
                  const pageMaxWidth = exportSettings.pageLayout === 'landscape' ? 250 : 170;
                  const pageMaxHeight = exportSettings.pageLayout === 'landscape' ? 160 : 200;

                  // Try to infer actual image dimensions from data URL header if possible
                  let imgWidth = pageMaxWidth;
                  let imgHeight = pageMaxHeight;
                  // Fallback: assume 2:1 width:height for landscape charts
                  imgHeight = Math.min(pageMaxHeight, Math.round(pageMaxWidth / 2));

                  // Adjust if height is too large
                  if (imgHeight > pageMaxHeight) {
                    imgHeight = pageMaxHeight;
                  }

                  pdf.addImage(imgData, 'PNG', 20, yPosition, imgWidth, imgHeight);
                  yPosition += imgHeight + 20;
                  console.log('Chart successfully added to PDF');
                } else {
                  throw new Error('Chart capture produced empty image');
                }
              
            } catch (canvasError) {
              console.error('Chart capture failed:', canvasError);
              pdf.setFontSize(12);
              pdf.text('Chart could not be captured. Please ensure chart is visible.', 20, yPosition);
              yPosition += 20;
            }
          } else {
            console.warn('No chart element found');
            pdf.setFontSize(12);
            pdf.text('No chart found to export. Please create a chart first.', 20, yPosition);
            yPosition += 20;
          }
        } catch (chartError) {
          console.error('Chart export error:', chartError);
          pdf.setFontSize(12);
          pdf.text('Chart export encountered an error', 20, yPosition);
          yPosition += 20;
        }
      }

      // Add data table if enabled and space allows
      if (exportSettings.includeData && yPosition < 250) {
        pdf.setFontSize(14);
        pdf.text('Data Summary', 20, yPosition);
        yPosition += 10;

        pdf.setFontSize(8);
        const headers = dataSet.headers.slice(0, 6); // Limit columns for PDF
        const columnWidth = (exportSettings.pageLayout === 'landscape' ? 250 : 170) / headers.length;

        // Headers
        headers.forEach((header, index) => {
          pdf.text(header, 20 + (index * columnWidth), yPosition);
        });
        yPosition += 5;

        // Data rows (limited)
        dataSet.rows.slice(0, 20).forEach((row, rowIndex) => {
          headers.forEach((header, colIndex) => {
            const value = String(row[header] || '').substring(0, 15);
            pdf.text(value, 20 + (colIndex * columnWidth), yPosition);
          });
          yPosition += 4;
          
          if (yPosition > 280) return; // Stop if page is full
        });
      }

      pdf.save(`${chartConfig.title || 'chart'}.pdf`);
      return true;
    } catch (error) {
      console.error('PDF export failed:', error);
      return false;
    }
  };

  const exportToXLSX = () => {
    try {
      // Validate data before processing
      if (!dataSet || !dataSet.rows || dataSet.rows.length === 0) {
        throw new Error('No data available for export');
      }

      const wb = XLSX.utils.book_new();

      // Limit data size to prevent memory issues (max 5000 rows for Excel)
      const limitedRows = dataSet.rows.slice(0, 5000);

      // Add raw data sheet with error handling
      try {
        const ws = XLSX.utils.json_to_sheet(limitedRows);
        XLSX.utils.book_append_sheet(wb, ws, 'Raw Data');
      } catch (dataError) {
        console.warn('Failed to add raw data sheet:', dataError);
        // Create a simple error sheet instead
        const errorWs = XLSX.utils.aoa_to_sheet([['Error'], ['Failed to process raw data'], ['Data too large or corrupted']]);
        XLSX.utils.book_append_sheet(wb, errorWs, 'Raw Data');
      }

      // Add processed chart data sheet with enhanced visualization data
      if (chartConfig.xColumn && chartConfig.yColumn) {
        try {
          // Get the processed data that's actually used in the chart
          const processedData = limitedRows.reduce((acc: any, row) => {
            try {
              const xVal = String(row[chartConfig.xColumn] || 'Unknown');
              const yVal = Number(row[chartConfig.yColumn]) || 0;

              // Filter out zero values like in the chart
              if (yVal === 0) return acc;

              if (!acc[xVal]) {
                acc[xVal] = { [chartConfig.xColumn]: xVal, values: [] };
              }
              acc[xVal].values.push(yVal);
              return acc;
            } catch (rowError) {
              console.warn('Error processing row:', rowError);
              return acc;
            }
          }, {});

          const chartData = Object.values(processedData).map((group: any) => {
            try {
              let aggregatedValue: number;

              switch (chartConfig.aggregation) {
                case 'sum':
                  aggregatedValue = group.values.reduce((sum: number, val: number) => sum + val, 0);
                  break;
                case 'average':
                  aggregatedValue = group.values.reduce((sum: number, val: number) => sum + val, 0) / group.values.length;
                  break;
                case 'count':
                  aggregatedValue = group.values.length;
                  break;
                default:
                  aggregatedValue = group.values.reduce((sum: number, val: number) => sum + val, 0);
              }

              return {
                [chartConfig.xColumn]: group[chartConfig.xColumn],
                [chartConfig.yColumn]: Math.round(aggregatedValue * 100) / 100,
              };
            } catch (groupError) {
              console.warn('Error processing group:', groupError);
              return null;
            }
          }).filter(item => item !== null); // Remove null items

          if (chartData.length > 0) {
            // Add chart instructions header
            const chartInstructions = [
              ['ChartCraft Visualization Data'],
              [''],
              ['Chart Type', chartConfig.type.toUpperCase()],
              ['X-Axis', chartConfig.xColumn],
              ['Y-Axis', chartConfig.yColumn],
              ['Aggregation', chartConfig.aggregation],
              [''],
              ['Instructions for Excel Chart Creation:'],
              ['1. Select the data below (including headers)'],
              ['2. Go to Insert > Charts > ' + chartConfig.type.charAt(0).toUpperCase() + chartConfig.type.slice(1) + ' Chart'],
              ['3. Customize as needed'],
              [''],
              ['Chart Data (Ready for Excel Charts):']
            ];

            // Create worksheet with instructions and data
            const combinedData = [
              ...chartInstructions,
              [chartConfig.xColumn, chartConfig.yColumn], // Headers
              ...chartData.map(row => [row[chartConfig.xColumn], row[chartConfig.yColumn]])
            ];

            const chartWs = XLSX.utils.aoa_to_sheet(combinedData);

            // Style the header rows
            if (chartWs['!merges']) chartWs['!merges'] = [];
            chartWs['!merges'].push({ s: { r: 0, c: 0 }, e: { r: 0, c: 1 } }); // Merge title

            XLSX.utils.book_append_sheet(wb, chartWs, 'Chart Data');
          }
        } catch (chartError) {
          console.warn('Failed to process chart data for Excel:', chartError);
        }
      }

      // Add summary sheet with chart configuration
      const summaryData = [
        ['ChartCraft Export Summary'],
        [''],
        ['Chart Configuration'],
        ['Title', chartConfig.title],
        ['Chart Type', chartConfig.type.toUpperCase()],
        ['X-Axis Column', chartConfig.xColumn],
        ['Y-Axis Column', chartConfig.yColumn],
        ['Aggregation Method', chartConfig.aggregation],
        ['Show Grid', chartConfig.showGrid ? 'Yes' : 'No'],
        ['Show Legend', chartConfig.showLegend ? 'Yes' : 'No'],
        [''],
        ['Data Source Information'],
        ['Original File Name', dataSet.fileName],
        ['Total Rows in Source', dataSet.rowCount],
        ['Total Columns', dataSet.headers.length],
        ['Available Columns', dataSet.headers.join(', ')],
        [''],
        ['Export Information'],
        ['Export Date', new Date().toLocaleDateString()],
        ['Export Time', new Date().toLocaleTimeString()],
        ['Generated by', 'ChartCraft Data Visualization Studio'],
      ];

      const summaryWs = XLSX.utils.aoa_to_sheet(summaryData);
      XLSX.utils.book_append_sheet(wb, summaryWs, 'Summary');

      XLSX.writeFile(wb, `${chartConfig.title || 'chart'}.xlsx`);
      return true;
    } catch (error) {
      console.error('XLSX export failed:', error);
      return false;
    }
  };

  const exportToCSV = () => {
    try {
      let csvContent = '';

      // Add comprehensive chart information header
      csvContent += `ChartCraft Export - ${chartConfig.title}\n`;
      csvContent += `Generated on: ${new Date().toLocaleDateString()} at ${new Date().toLocaleTimeString()}\n`;
      csvContent += '\n';
      csvContent += 'CHART CONFIGURATION\n';
      csvContent += `Chart Type: ${chartConfig.type.toUpperCase()}\n`;
      csvContent += `X-Axis Column: ${chartConfig.xColumn}\n`;
      csvContent += `Y-Axis Column: ${chartConfig.yColumn}\n`;
      csvContent += `Data Aggregation: ${chartConfig.aggregation}\n`;
      csvContent += `Zero Values: Filtered out (hidden in chart)\n`;
      csvContent += `Source File: ${dataSet.fileName}\n`;
      csvContent += '\n';

      // Decide what to export based on chart configuration
      if (chartConfig.xColumn && chartConfig.yColumn) {
        // Export processed chart data
        csvContent += 'CHART VISUALIZATION DATA\n';
        csvContent += 'This data represents exactly what appears in your chart\n';
        csvContent += `${chartConfig.xColumn},${chartConfig.yColumn}\n`;

        // Get processed data (matching the chart logic exactly)
        const processedData = dataSet.rows.reduce((acc: any, row) => {
          const xVal = String(row[chartConfig.xColumn] || 'Unknown');
          const yVal = Number(row[chartConfig.yColumn]) || 0;

          if (!acc[xVal]) {
            acc[xVal] = { [chartConfig.xColumn]: xVal, values: [] };
          }
          acc[xVal].values.push(yVal);
          return acc;
        }, {});

        const chartData = Object.values(processedData).map((group: any) => {
          let aggregatedValue: number;

          switch (chartConfig.aggregation) {
            case 'sum':
              aggregatedValue = group.values.reduce((sum: number, val: number) => sum + val, 0);
              break;
            case 'average':
              aggregatedValue = group.values.reduce((sum: number, val: number) => sum + val, 0) / group.values.length;
              break;
            case 'count':
              aggregatedValue = group.values.length;
              break;
            default:
              aggregatedValue = group.values.reduce((sum: number, val: number) => sum + val, 0);
          }

          return {
            [chartConfig.xColumn]: group[chartConfig.xColumn],
            [chartConfig.yColumn]: Math.round(aggregatedValue * 100) / 100,
          };
        }).filter(item => item[chartConfig.yColumn] !== 0); // Filter out zero values like in chart

        // Add chart data rows
        chartData.forEach(row => {
          const xValue = String(row[chartConfig.xColumn] || '');
          const yValue = String(row[chartConfig.yColumn] || '');

          // Escape CSV values
          const escapedX = xValue.includes(',') || xValue.includes('"') ? `"${xValue.replace(/"/g, '""')}"` : xValue;
          const escapedY = yValue.includes(',') || yValue.includes('"') ? `"${yValue.replace(/"/g, '""')}"` : yValue;

          csvContent += `${escapedX},${escapedY}\n`;
        });

        csvContent += '\n';
      }

      // Add raw data
      csvContent += 'Raw Data\n';
      const headers = dataSet.headers.join(',');
      csvContent += headers + '\n';

      dataSet.rows.forEach(row => {
        const rowData = dataSet.headers.map(header => {
          const value = row[header];
          const stringValue = String(value || '');
          if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
            return `"${stringValue.replace(/"/g, '""')}"`;
          }
          return stringValue;
        }).join(',');
        csvContent += rowData + '\n';
      });

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      saveAs(blob, `${chartConfig.title || 'chart'}.csv`);
      return true;
    } catch (error) {
      console.error('CSV export failed:', error);
      return false;
    }
  };

  const handleExport = async () => {
    setIsExporting(true);
    setExportStatus('idle');
    setExportMessage('');

    try {
      let success = false;
      
      switch (exportSettings.format) {
        case 'pdf':
          success = await exportToPDF();
          break;
        case 'xlsx':
          success = exportToXLSX();
          break;
        case 'csv':
          success = exportToCSV();
          break;
      }

      if (success) {
        setExportStatus('success');
        setExportMessage(`Successfully exported as ${exportSettings.format.toUpperCase()}`);
      } else {
        setExportStatus('error');
        setExportMessage('Export failed. Please try again.');
      }
    } catch (error) {
      setExportStatus('error');
      setExportMessage('An error occurred during export.');
    } finally {
      setIsExporting(false);
    }
  };

  const resetToUpload = () => {
    setAppState(prev => ({
      ...prev,
      currentStep: 'upload',
      dataSet: null,
      error: null,
    }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold">Export Your Charts</h2>
          <p className="text-muted-foreground">
            Download your visualizations and data in various formats
          </p>
        </div>
        
        <Button variant="outline" onClick={resetToUpload}>
          <Upload className="w-4 h-4 mr-2" />
          New Project
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Export Configuration */}
        <div className="lg:col-span-1 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Export Format</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {EXPORT_FORMATS.map((format) => {
                const Icon = format.icon;
                return (
                  <button
                    key={format.id}
                    onClick={() => updateExportSettings({ format: format.id as any })}
                    className={cn(
                      "w-full flex items-center space-x-3 p-3 rounded-lg border text-left transition-all",
                      exportSettings.format === format.id
                        ? "border-primary bg-primary/5 text-primary"
                        : "border-border hover:border-primary/50"
                    )}
                  >
                    <Icon className="w-5 h-5" />
                    <div>
                      <div className="font-medium">{format.name}</div>
                      <div className="text-xs text-muted-foreground">{format.description}</div>
                    </div>
                  </button>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Export Options</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {exportSettings.format === 'pdf' && (
                <>
                  <div className="space-y-2">
                    <Label>Page Layout</Label>
                    <Select 
                      value={exportSettings.pageLayout} 
                      onValueChange={(value) => updateExportSettings({ pageLayout: value as any })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="portrait">Portrait</SelectItem>
                        <SelectItem value="landscape">Landscape</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label>Quality</Label>
                    <Select 
                      value={exportSettings.quality} 
                      onValueChange={(value) => updateExportSettings({ quality: value as any })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="low">Low (Fast)</SelectItem>
                        <SelectItem value="medium">Medium</SelectItem>
                        <SelectItem value="high">High (Slow)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex items-center justify-between">
                    <Label>Include Chart</Label>
                    <Switch
                      checked={exportSettings.includeChart}
                      onCheckedChange={(checked) => updateExportSettings({ includeChart: checked })}
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <Label>Include Data Table</Label>
                    <Switch
                      checked={exportSettings.includeData}
                      onCheckedChange={(checked) => updateExportSettings({ includeData: checked })}
                    />
                  </div>
                </>
              )}

              {exportSettings.format === 'xlsx' && (
                <div className="flex items-center justify-between">
                  <Label>Include Summary Sheet</Label>
                  <Switch
                    checked={exportSettings.includeChart}
                    onCheckedChange={(checked) => updateExportSettings({ includeChart: checked })}
                  />
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Preview and Export */}
        <div className="lg:col-span-2 space-y-4">
          {/* Chart Preview */}
          {exportSettings.includeChart && chartConfig.xColumn && chartConfig.yColumn && (
            <Card>
              <CardHeader>
                <CardTitle>Chart Preview</CardTitle>
                <p className="text-sm text-muted-foreground">
                  This chart will be included in your export
                </p>
              </CardHeader>
              <CardContent className="export-chart-preview">
                <ChartPreview />
              </CardContent>
            </Card>
          )}

          {/* Offscreen fixed export target to ensure measurable SVG for capture */}
          <div style={{ position: 'fixed', left: -10000, top: -10000, width: 1000, height: 500, pointerEvents: 'none', opacity: 0 }}>
            <div id="export-chart-target" ref={exportChartRef} style={{ width: 1000, height: 500, background: '#ffffff' }}>
              <ChartExportTarget />
            </div>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Export Preview</CardTitle>
              <p className="text-sm text-muted-foreground">
                {chartConfig.title} • {exportSettings.format.toUpperCase()} Format
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="bg-muted/20 rounded-lg p-6 text-center">
                <div className="space-y-4">
                  <div className="w-16 h-16 bg-primary/10 rounded-lg flex items-center justify-center mx-auto">
                    {exportSettings.format === 'pdf' && <FileText className="w-8 h-8 text-primary" />}
                    {exportSettings.format === 'xlsx' && <FileSpreadsheet className="w-8 h-8 text-primary" />}
                    {exportSettings.format === 'csv' && <FileText className="w-8 h-8 text-primary" />}
                  </div>

                  <div>
                    <h3 className="font-medium">{chartConfig.title}.{exportSettings.format}</h3>
                    <p className="text-sm text-muted-foreground">
                      {exportSettings.format === 'pdf' && 'PDF document with chart and data table'}
                      {exportSettings.format === 'xlsx' && 'Excel spreadsheet with data and summary'}
                      {exportSettings.format === 'csv' && 'Raw data in CSV format'}
                    </p>
                  </div>

                  <div className="text-xs text-muted-foreground space-y-1">
                    <div>• {dataSet.rowCount} rows of data</div>
                    <div>• {dataSet.headers.length} columns</div>
                    {exportSettings.format === 'pdf' && exportSettings.includeChart && processedData.length > 0 && <div>• Chart visualization ({processedData.length} data points)</div>}
                    {exportSettings.format === 'xlsx' && exportSettings.includeChart && <div>• Chart data ready for Excel charts</div>}
                    {exportSettings.format === 'csv' && chartConfig.xColumn && chartConfig.yColumn && <div>• Processed chart data included</div>}
                  </div>
                </div>
              </div>

              <Button 
                onClick={handleExport} 
                disabled={isExporting}
                className="w-full"
                size="lg"
              >
                {isExporting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                    Exporting...
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4 mr-2" />
                    Export {exportSettings.format.toUpperCase()}
                  </>
                )}
              </Button>

              {exportStatus !== 'idle' && (
                <div className={cn(
                  "flex items-center space-x-2 p-3 rounded-lg",
                  exportStatus === 'success' && "bg-green-50 dark:bg-green-950 text-green-700 dark:text-green-400",
                  exportStatus === 'error' && "bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-400"
                )}>
                  {exportStatus === 'success' && <CheckCircle className="w-4 h-4" />}
                  {exportStatus === 'error' && <AlertCircle className="w-4 h-4" />}
                  <span className="text-sm">{exportMessage}</span>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Export Statistics */}
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            <Card>
              <CardContent className="p-4">
                <div className="text-xl font-bold">{dataSet.rowCount}</div>
                <div className="text-sm text-muted-foreground">Rows to Export</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xl font-bold">{dataSet.headers.length}</div>
                <div className="text-sm text-muted-foreground">Columns</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xl font-bold">{Math.round(dataSet.fileSize / 1024)}KB</div>
                <div className="text-sm text-muted-foreground">Original Size</div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
