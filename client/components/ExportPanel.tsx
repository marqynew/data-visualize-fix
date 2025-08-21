import { useState, useMemo } from "react";
import { AppState, ExportSettings } from "@shared/types";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Switch } from "./ui/switch";
import { Label } from "./ui/label";
import { FileText, Download, Image, FileSpreadsheet, CheckCircle, AlertCircle, Upload } from "lucide-react";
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

  const updateExportSettings = (updates: Partial<ExportSettings>) => {
    setAppState(prev => ({
      ...prev,
      exportSettings: { ...prev.exportSettings, ...updates },
    }));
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

          // Enhanced selectors targeting the preview chart in export panel
          const chartSelectors = [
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
          for (const selector of chartSelectors) {
            try {
              const elements = document.querySelectorAll(selector);
              for (const element of elements) {
                if (element && element.clientWidth > 0 && element.clientHeight > 0) {
                  chartElement = element;
                  console.log(`Found chart with selector: ${selector}`);
                  break;
                }
              }
              if (chartElement) break;
            } catch (e) {
              continue;
            }
          }

          if (chartElement && chartElement.clientWidth > 0 && chartElement.clientHeight > 0) {
            // Wait longer for chart to be fully rendered and animations to complete
            await new Promise(resolve => setTimeout(resolve, 2000));

            try {
              // Find the best capture element - prioritize the export chart preview
              let captureElement: Element;
              const exportPreview = chartElement.closest('.export-chart-preview');
              if (exportPreview) {
                captureElement = exportPreview;
              } else {
                captureElement = chartElement.closest('.chart-container') ||
                               chartElement.closest('.recharts-wrapper') ||
                               chartElement;
              }

              console.log('Attempting to capture element:', captureElement);

              // Try simplified html2canvas approach first
              const canvas = await html2canvas(captureElement as HTMLElement, {
                backgroundColor: '#ffffff',
                scale: 1,
                useCORS: false, // Disable CORS for better compatibility
                allowTaint: true,
                logging: false, // Disable logging to avoid console spam
                foreignObjectRendering: true, // Enable for better SVG support
                removeContainer: true, // Remove container after capture
                width: captureElement.clientWidth,
                height: captureElement.clientHeight,
                windowWidth: captureElement.clientWidth,
                windowHeight: captureElement.clientHeight,
                x: 0,
                y: 0,
                scrollX: 0,
                scrollY: 0,
                onclone: (clonedDoc, element) => {
                  try {
                    // Force display styles in cloned document
                    const clonedElement = element;
                    clonedElement.style.display = 'block';
                    clonedElement.style.visibility = 'visible';
                    clonedElement.style.opacity = '1';
                    clonedElement.style.position = 'static';

                    // Handle all recharts elements
                    const rechartElements = clonedDoc.querySelectorAll('[class*="recharts"]');
                    rechartElements.forEach((el: any) => {
                      el.style.display = 'block';
                      el.style.visibility = 'visible';
                      el.style.opacity = '1';
                    });

                    // Handle SVG elements specifically
                    const svgs = clonedDoc.querySelectorAll('svg');
                    svgs.forEach((svg: any) => {
                      svg.style.display = 'block';
                      svg.style.visibility = 'visible';
                      svg.style.backgroundColor = '#ffffff';
                      svg.setAttribute('width', svg.getAttribute('width') || '400');
                      svg.setAttribute('height', svg.getAttribute('height') || '300');
                    });

                    console.log('Cloned document prepared successfully');
                  } catch (cloneError) {
                    console.warn('Error in onclone:', cloneError);
                  }
                }
              });

              if (canvas && canvas.width > 0 && canvas.height > 0) {
                const imgData = canvas.toDataURL('image/png', 1.0);

                // Check if image actually contains data
                if (imgData && imgData !== 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==') {
                  const maxWidth = exportSettings.pageLayout === 'landscape' ? 250 : 170;
                  const maxHeight = exportSettings.pageLayout === 'landscape' ? 160 : 200;

                  let imgWidth = maxWidth;
                  let imgHeight = (canvas.height * imgWidth) / canvas.width;

                  // Adjust if height is too large
                  if (imgHeight > maxHeight) {
                    imgHeight = maxHeight;
                    imgWidth = (canvas.width * imgHeight) / canvas.height;
                  }

                  pdf.addImage(imgData, 'PNG', 20, yPosition, imgWidth, imgHeight);
                  yPosition += imgHeight + 20;
                  console.log('Chart successfully added to PDF');
                } else {
                  throw new Error('Chart capture produced empty image');
                }
              } else {
                throw new Error('Chart capture failed - empty canvas');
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
