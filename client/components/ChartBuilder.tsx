import { useState, useMemo } from "react";
import { AppState, ChartConfig } from "@shared/types";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Switch } from "./ui/switch";
import { BarChart, Bar, LineChart, Line, ScatterChart, Scatter, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { BarChart3, LineChart as LineChartIcon, Sparkles as ScatterIcon, PieChart as PieChartIcon, Download, Settings } from "lucide-react";
import { cn } from "@/lib/utils";

interface ChartBuilderProps {
  appState: AppState;
  setAppState: (updater: (prev: AppState) => AppState) => void;
}

const CHART_TYPES = [
  { id: 'bar', name: 'Bar Chart', icon: BarChart3, description: 'Compare categories' },
  { id: 'line', name: 'Line Chart', icon: LineChartIcon, description: 'Show trends over time' },
  { id: 'scatter', name: 'Scatter Plot', icon: ScatterIcon, description: 'Show relationships' },
  { id: 'pie', name: 'Pie Chart', icon: PieChartIcon, description: 'Show proportions' },
] as const;

const DEFAULT_COLORS = ['#3B82F6', '#EF4444', '#10B981', '#F59E0B', '#8B5CF6', '#F97316', '#06B6D4', '#84CC16'];

// Custom tooltip component for better display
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

// Custom tooltip component specifically for Scatter Plot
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

// Custom tooltip component specifically for Pie Chart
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

export default function ChartBuilder({ appState, setAppState }: ChartBuilderProps) {
  const [showConfig, setShowConfig] = useState(true);
  const { dataSet, chartConfig } = appState;

  if (!dataSet) return null;

  const updateChartConfig = (updates: Partial<ChartConfig>) => {
    setAppState(prev => ({
      ...prev,
      chartConfig: { ...prev.chartConfig, ...updates },
    }));
  };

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

  const renderChart = () => {
    if (!chartConfig.xColumn || !chartConfig.yColumn || processedData.length === 0) {
      return (
        <div className="h-96 flex items-center justify-center text-muted-foreground">
          <div className="text-center">
            <BarChart3 className="w-16 h-16 mx-auto mb-4 opacity-50" />
            <p>Configure your chart to see the visualization</p>
            <p className="text-sm">Select X and Y columns to get started</p>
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
          <ResponsiveContainer width="100%" height={400}>
            <BarChart {...commonProps}>
              {chartConfig.showGrid && <CartesianGrid strokeDasharray="3 3" />}
              <XAxis
                dataKey={chartConfig.xColumn}
                angle={processedData.length > 10 ? -45 : 0}
                textAnchor={processedData.length > 10 ? "end" : "middle"}
                height={processedData.length > 10 ? 80 : 60}
                interval={processedData.length > 20 ? Math.floor(processedData.length / 10) : 0}
              />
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
          <ResponsiveContainer width="100%" height={400}>
            <LineChart {...commonProps}>
              {chartConfig.showGrid && <CartesianGrid strokeDasharray="3 3" />}
              <XAxis
                dataKey={chartConfig.xColumn}
                angle={processedData.length > 10 ? -45 : 0}
                textAnchor={processedData.length > 10 ? "end" : "middle"}
                height={processedData.length > 10 ? 80 : 60}
                interval={processedData.length > 20 ? Math.floor(processedData.length / 10) : 0}
              />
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
          <ResponsiveContainer width="100%" height={400}>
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
          <ResponsiveContainer width="100%" height={400}>
            <PieChart>
              <Pie
                data={processedData}
                dataKey={chartConfig.yColumn}
                nameKey={chartConfig.xColumn}
                cx="50%"
                cy="50%"
                outerRadius={120}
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

  const numericColumns = dataSet.headers.filter(header => {
    // First check if header itself is valid
    if (!header || header.trim() === '') return false;

    const sample = dataSet.rows.slice(0, 10);
    return sample.some(row => !isNaN(Number(row[header])) && row[header] !== null && row[header] !== '');
  });

  const proceedToExport = () => {
    setAppState(prev => ({ ...prev, currentStep: 'export' }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold">Chart Builder</h2>
          <p className="text-muted-foreground">Create interactive visualizations from your data</p>
        </div>
        
        <div className="flex items-center space-x-2">
          <Button
            variant="outline"
            onClick={() => setShowConfig(!showConfig)}
          >
            <Settings className="w-4 h-4 mr-2" />
            {showConfig ? 'Hide' : 'Show'} Config
          </Button>
          <Button onClick={proceedToExport}>
            <Download className="w-4 h-4 mr-2" />
            Export Charts
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Configuration Panel */}
        {showConfig && (
          <div className="lg:col-span-1 space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Chart Type</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {CHART_TYPES.map((type) => {
                  const Icon = type.icon;
                  return (
                    <button
                      key={type.id}
                      onClick={() => updateChartConfig({ type: type.id as any })}
                      className={cn(
                        "w-full flex items-center space-x-3 p-3 rounded-lg border text-left transition-all",
                        chartConfig.type === type.id
                          ? "border-primary bg-primary/5 text-primary"
                          : "border-border hover:border-primary/50"
                      )}
                    >
                      <Icon className="w-5 h-5" />
                      <div>
                        <div className="font-medium">{type.name}</div>
                        <div className="text-xs text-muted-foreground">{type.description}</div>
                      </div>
                    </button>
                  );
                })}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Data Configuration</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="x-column">X-Axis Column</Label>
                  <Select value={chartConfig.xColumn || undefined} onValueChange={(value) => updateChartConfig({ xColumn: value })}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select column" />
                    </SelectTrigger>
                    <SelectContent>
                      {dataSet.headers.filter(header => header && header.trim() !== '').map((header) => (
                        <SelectItem key={header} value={header}>{header}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="y-column">Y-Axis Column</Label>
                  <Select value={chartConfig.yColumn || undefined} onValueChange={(value) => updateChartConfig({ yColumn: value })}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select column" />
                    </SelectTrigger>
                    <SelectContent>
                      {numericColumns.filter(header => header && header.trim() !== '').map((header) => (
                        <SelectItem key={header} value={header}>{header}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="aggregation">Aggregation</Label>
                  <Select value={chartConfig.aggregation} onValueChange={(value) => updateChartConfig({ aggregation: value as any })}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="sum">Sum</SelectItem>
                      <SelectItem value="average">Average</SelectItem>
                      <SelectItem value="count">Count</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="title">Chart Title</Label>
                  <Input
                    value={chartConfig.title}
                    onChange={(e) => updateChartConfig({ title: e.target.value })}
                    placeholder="Enter chart title"
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Styling</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <Label htmlFor="show-grid">Show Grid</Label>
                  <Switch
                    checked={chartConfig.showGrid}
                    onCheckedChange={(checked) => updateChartConfig({ showGrid: checked })}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <Label htmlFor="show-legend">Show Legend</Label>
                  <Switch
                    checked={chartConfig.showLegend}
                    onCheckedChange={(checked) => updateChartConfig({ showLegend: checked })}
                  />
                </div>

                <div className="space-y-2">
                  <Label>Colors</Label>
                  <div className="grid grid-cols-4 gap-2">
                    {DEFAULT_COLORS.map((color, index) => (
                      <button
                        key={color}
                        onClick={() => {
                          const newColors = [...chartConfig.colors];
                          newColors[0] = color;
                          updateChartConfig({ colors: newColors });
                        }}
                        className={cn(
                          "w-8 h-8 rounded border-2 transition-all",
                          chartConfig.colors[0] === color ? "border-foreground scale-110" : "border-transparent"
                        )}
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Chart Display */}
        <div className={cn("space-y-4", showConfig ? "lg:col-span-3" : "lg:col-span-4")}>
          <Card>
            <CardHeader>
              <CardTitle>{chartConfig.title}</CardTitle>
              {processedData.length > 0 && (
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">
                    {processedData.length} data points • {chartConfig.aggregation} of {chartConfig.yColumn} by {chartConfig.xColumn}
                  </p>

                  {/* Info about zero value filtering */}
                  {(() => {
                    const totalGroups = new Set(dataSet.rows.map(row => String(row[chartConfig.xColumn] || 'Unknown'))).size;
                    const zeroValuesFiltered = totalGroups - processedData.length;

                    return zeroValuesFiltered > 0 && (
                      <p className="text-xs text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/20 p-2 rounded">
                        ℹ️ Hiding {zeroValuesFiltered} categories with zero values for cleaner visualization
                      </p>
                    );
                  })()}

                  {/* Show warning if data was sampled */}
                  {(() => {
                    const uniqueXValues = new Set(dataSet.rows.map(row => String(row[chartConfig.xColumn] || 'Unknown')));
                    return uniqueXValues.size > 50 && (
                      <p className="text-xs text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/20 p-2 rounded">
                        ⚠️ Displaying top 50 data points for better readability. Total unique values: {uniqueXValues.size}
                      </p>
                    );
                  })()}
                </div>
              )}
            </CardHeader>
            <CardContent className="chart-container">
              {renderChart()}
            </CardContent>
          </Card>

          {/* Chart Statistics */}
          {processedData.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Card>
                <CardContent className="p-4">
                  <div className="text-2xl font-bold">{processedData.length}</div>
                  <div className="text-sm text-muted-foreground">Data Points</div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <div className="text-2xl font-bold">
                    {Math.round(Math.max(...processedData.map(d => d[chartConfig.yColumn])) * 100) / 100}
                  </div>
                  <div className="text-sm text-muted-foreground">Maximum</div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <div className="text-2xl font-bold">
                    {Math.round(Math.min(...processedData.map(d => d[chartConfig.yColumn])) * 100) / 100}
                  </div>
                  <div className="text-sm text-muted-foreground">Minimum</div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <div className="text-2xl font-bold">
                    {Math.round((processedData.reduce((sum, d) => sum + d[chartConfig.yColumn], 0) / processedData.length) * 100) / 100}
                  </div>
                  <div className="text-sm text-muted-foreground">Average</div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
