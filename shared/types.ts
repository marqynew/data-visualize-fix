export interface DataRow {
  [key: string]: string | number | null;
}

export interface DataSet {
  headers: string[];
  rows: DataRow[];
  fileName: string;
  fileSize: number;
  rowCount: number;
}

export interface ChartConfig {
  type: 'bar' | 'line' | 'scatter' | 'pie';
  xColumn: string;
  yColumn: string;
  title: string;
  colors: string[];
  showGrid: boolean;
  showLegend: boolean;
  aggregation: 'sum' | 'average' | 'count';
  groupBy?: string;
}

export interface ExportSettings {
  format: 'pdf' | 'xlsx' | 'csv';
  quality: 'low' | 'medium' | 'high';
  includeChart: boolean;
  includeData: boolean;
  pageLayout: 'portrait' | 'landscape';
}

export interface AppState {
  currentStep: 'upload' | 'preview' | 'visualize' | 'export';
  dataSet: DataSet | null;
  chartConfig: ChartConfig;
  exportSettings: ExportSettings;
  isDarkMode: boolean;
  isLoading: boolean;
  error: string | null;
}
