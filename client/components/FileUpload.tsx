import { useCallback, useState } from "react";
import { Upload, FileText, AlertCircle, CheckCircle } from "lucide-react";
import { Button } from "./ui/button";
import { cn } from "@/lib/utils";
import { AppState, DataSet } from "@shared/types";
import Papa from "papaparse";
import * as XLSX from "xlsx";

interface FileUploadProps {
  appState: AppState;
  setAppState: (updater: (prev: AppState) => AppState) => void;
}

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const ACCEPTED_TYPES = ['.csv', '.xlsx', '.xls'];

export default function FileUpload({ appState, setAppState }: FileUploadProps) {
  const [dragActive, setDragActive] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<'idle' | 'processing' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  const processFile = useCallback(async (file: File): Promise<DataSet> => {
    const fileExtension = file.name.toLowerCase().split('.').pop();
    
    if (fileExtension === 'csv') {
      return new Promise((resolve, reject) => {
        Papa.parse(file, {
          header: false, // Parse as array first to clean the data
          skipEmptyLines: true,
          complete: (results) => {
            if (results.errors.length > 0) {
              reject(new Error(`CSV parsing error: ${results.errors[0].message}`));
              return;
            }

            let rawData = results.data as string[][];

            // Remove completely empty rows
            rawData = rawData.filter(row =>
              row && row.some(cell => cell && String(cell).trim() !== '')
            );

            if (rawData.length === 0) {
              reject(new Error('No valid data found in CSV'));
              return;
            }

            // Find the best header row (usually the row with the most non-empty cells)
            let headerRowIndex = 0;
            let maxCells = 0;

            for (let i = 0; i < Math.min(5, rawData.length); i++) {
              const nonEmptyCells = rawData[i].filter(cell =>
                cell && String(cell).trim() !== ''
              ).length;

              if (nonEmptyCells > maxCells) {
                maxCells = nonEmptyCells;
                headerRowIndex = i;
              }
            }

            // Extract headers and clean them
            const rawHeaders = rawData[headerRowIndex] || [];
            const headers = rawHeaders
              .map((header, index) => {
                const cleanHeader = String(header || `Column_${index + 1}`).trim();
                // Replace problematic characters and ensure unique names
                return cleanHeader || `Column_${index + 1}`;
              })
              .filter((header, index, array) => {
                // Keep only headers that are meaningful and not duplicates
                const isDuplicate = array.indexOf(header) !== index;
                const isMeaningful = !header.match(/^(undefined|null|_\d*|Column_\d*)$/i) || header.startsWith('Column_');
                return !isDuplicate && isMeaningful;
              });

            // Process data rows (skip the header row and any metadata rows)
            const dataRows = rawData.slice(headerRowIndex + 1);

            const processedRows = dataRows
              .filter((row, index) => {
                // Filter out rows that look like metadata/footers
                const firstCell = String(row[0] || '').trim().toLowerCase();
                const isMetadata = firstCell.includes('sumber') ||
                                 firstCell.includes('source') ||
                                 firstCell.includes('total') ||
                                 firstCell.includes('jumlah') ||
                                 firstCell.match(/^(catatan|note|keterangan)/i) ||
                                 row.every(cell => !cell || String(cell).trim() === '');

                return !isMetadata;
              })
              .map(row => {
                const rowObj: any = {};
                headers.forEach((header, index) => {
                  const cellValue = row[index];
                  // Clean cell values
                  if (cellValue !== undefined && cellValue !== null) {
                    const stringValue = String(cellValue).trim();
                    if (stringValue === '' || stringValue === 'undefined' || stringValue === 'null') {
                      rowObj[header] = null;
                    } else {
                      // Enhanced number parsing for Indonesian (comma) and international (dot) decimals
                      const cleanedValue = stringValue.replace(/[\s]/g, ''); // Remove spaces

                      // Check if it's a number with different decimal separators
                      let numValue: number | null = null;

                      // Pattern for Indonesian format: 1.234.567,89 or 1234,89
                      if (cleanedValue.match(/^[\d.]*,\d{1,4}$/)) {
                        const indonesianNumber = cleanedValue.replace(/\./g, '').replace(',', '.');
                        const parsed = Number(indonesianNumber);
                        if (!isNaN(parsed)) numValue = parsed;
                      }
                      // Pattern for international format: 1,234,567.89 or 1234.89
                      else if (cleanedValue.match(/^[\d,]*\.?\d*$/)) {
                        const internationalNumber = cleanedValue.replace(/,/g, '');
                        const parsed = Number(internationalNumber);
                        if (!isNaN(parsed)) numValue = parsed;
                      }
                      // Simple integer
                      else if (cleanedValue.match(/^\d+$/)) {
                        numValue = Number(cleanedValue);
                      }

                      rowObj[header] = numValue !== null ? numValue : stringValue;
                    }
                  } else {
                    rowObj[header] = null;
                  }
                });
                return rowObj;
              })
              .slice(0, 1000); // Limit to first 1000 rows for performance

            resolve({
              headers,
              rows: processedRows,
              fileName: file.name,
              fileSize: file.size,
              rowCount: processedRows.length,
            });
          },
          error: (error) => reject(error),
        });
      });
    } else if (fileExtension === 'xlsx' || fileExtension === 'xls') {
      const arrayBuffer = await file.arrayBuffer();
      const workbook = XLSX.read(arrayBuffer, { type: 'array' });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

      if (jsonData.length === 0) {
        throw new Error('No data found in the spreadsheet');
      }

      let rawData = jsonData as any[][];

      // Remove completely empty rows
      rawData = rawData.filter(row =>
        row && row.some(cell => cell !== undefined && cell !== null && String(cell).trim() !== '')
      );

      if (rawData.length === 0) {
        throw new Error('No valid data found in the spreadsheet');
      }

      // Find the best header row (usually the row with the most non-empty cells)
      let headerRowIndex = 0;
      let maxCells = 0;

      for (let i = 0; i < Math.min(5, rawData.length); i++) {
        const nonEmptyCells = rawData[i].filter(cell =>
          cell !== undefined && cell !== null && String(cell).trim() !== ''
        ).length;

        if (nonEmptyCells > maxCells) {
          maxCells = nonEmptyCells;
          headerRowIndex = i;
        }
      }

      // Extract headers and clean them
      const rawHeaders = rawData[headerRowIndex] || [];
      const headers = rawHeaders
        .map((header, index) => {
          const cleanHeader = String(header || `Column_${index + 1}`).trim();
          return cleanHeader || `Column_${index + 1}`;
        })
        .filter((header, index, array) => {
          const isDuplicate = array.indexOf(header) !== index;
          const isMeaningful = !header.match(/^(undefined|null|_\d*)$/i) || header.startsWith('Column_');
          return !isDuplicate && isMeaningful;
        });

      // Process data rows
      const dataRows = rawData.slice(headerRowIndex + 1);

      const processedRows = dataRows
        .filter((row) => {
          const firstCell = String(row[0] || '').trim().toLowerCase();
          const isMetadata = firstCell.includes('sumber') ||
                           firstCell.includes('source') ||
                           firstCell.includes('total') ||
                           firstCell.includes('jumlah') ||
                           firstCell.match(/^(catatan|note|keterangan)/i) ||
                           row.every(cell => !cell || String(cell).trim() === '');

          return !isMetadata;
        })
        .map((row: any) => {
          const rowObj: any = {};
          headers.forEach((header, index) => {
            const cellValue = row[index];
            if (cellValue !== undefined && cellValue !== null) {
              const stringValue = String(cellValue).trim();
              if (stringValue === '' || stringValue === 'undefined' || stringValue === 'null') {
                rowObj[header] = null;
              } else {
                // Enhanced number parsing for Indonesian (comma) and international (dot) decimals
                const cleanedValue = stringValue.replace(/[\s]/g, ''); // Remove spaces

                // Check if it's a number with different decimal separators
                let numValue: number | null = null;

                // Pattern for Indonesian format: 1.234.567,89 or 1234,89
                if (cleanedValue.match(/^[\d.]*,\d{1,4}$/)) {
                  const indonesianNumber = cleanedValue.replace(/\./g, '').replace(',', '.');
                  const parsed = Number(indonesianNumber);
                  if (!isNaN(parsed)) numValue = parsed;
                }
                // Pattern for international format: 1,234,567.89 or 1234.89
                else if (cleanedValue.match(/^[\d,]*\.?\d*$/)) {
                  const internationalNumber = cleanedValue.replace(/,/g, '');
                  const parsed = Number(internationalNumber);
                  if (!isNaN(parsed)) numValue = parsed;
                }
                // Simple integer
                else if (cleanedValue.match(/^\d+$/)) {
                  numValue = Number(cleanedValue);
                }

                rowObj[header] = numValue !== null ? numValue : stringValue;
              }
            } else {
              rowObj[header] = null;
            }
          });
          return rowObj;
        })
        .slice(0, 1000); // Limit to first 1000 rows

      return {
        headers,
        rows: processedRows,
        fileName: file.name,
        fileSize: file.size,
        rowCount: processedRows.length,
      };
    } else {
      throw new Error('Unsupported file format');
    }
  }, []);

  const handleFileUpload = useCallback(async (file: File) => {
    setErrorMessage('');
    setUploadStatus('processing');
    setAppState(prev => ({ ...prev, isLoading: true, error: null }));

    try {
      // Validate file size
      if (file.size > MAX_FILE_SIZE) {
        throw new Error('File size exceeds 10MB limit');
      }

      // Validate file type
      const fileExtension = '.' + file.name.toLowerCase().split('.').pop();
      if (!ACCEPTED_TYPES.includes(fileExtension)) {
        throw new Error('Only CSV and Excel files are supported');
      }

      const dataSet = await processFile(file);

      // Additional validation for processed data
      if (!dataSet.headers || dataSet.headers.length === 0) {
        throw new Error('No valid columns found in the file. Please check your file format.');
      }

      if (!dataSet.rows || dataSet.rows.length === 0) {
        throw new Error('No valid data rows found in the file. Please check if your file contains data.');
      }

      setAppState(prev => ({
        ...prev,
        dataSet,
        currentStep: 'preview',
        isLoading: false,
        error: null,
      }));

      setUploadStatus('success');
    } catch (error) {
      let message = 'Failed to process file';

      if (error instanceof Error) {
        message = error.message;

        // Provide more helpful error messages
        if (message.includes('CSV parsing error')) {
          message = 'CSV file format error. Please check if your file is properly formatted.';
        } else if (message.includes('No data found')) {
          message = 'No data found in the file. Please check if your file contains valid data.';
        }
      }

      setErrorMessage(message);
      setUploadStatus('error');
      setAppState(prev => ({
        ...prev,
        isLoading: false,
        error: message
      }));
    }
  }, [processFile, setAppState]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) {
      handleFileUpload(files[0]);
    }
  }, [handleFileUpload]);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      handleFileUpload(files[0]);
    }
  }, [handleFileUpload]);

  const getSampleData = async (sampleType: 'sales' | 'weather' | 'population') => {
    setUploadStatus('processing');
    setAppState(prev => ({ ...prev, isLoading: true }));

    // Simulate loading and create sample data
    setTimeout(() => {
      let sampleData: DataSet;

      if (sampleType === 'sales') {
        sampleData = {
          headers: ['Month', 'Product', 'Sales', 'Revenue', 'Region', 'Category'],
          rows: [
            { Month: 'January', Product: 'Laptop Pro', Sales: 150, Revenue: 225000, Region: 'North', Category: 'Electronics' },
            { Month: 'January', Product: 'Smartphone X', Sales: 200, Revenue: 160000, Region: 'South', Category: 'Electronics' },
            { Month: 'January', Product: 'Tablet Air', Sales: 120, Revenue: 84000, Region: 'East', Category: 'Electronics' },
            { Month: 'February', Product: 'Laptop Pro', Sales: 180, Revenue: 270000, Region: 'North', Category: 'Electronics' },
            { Month: 'February', Product: 'Smartphone X', Sales: 220, Revenue: 176000, Region: 'South', Category: 'Electronics' },
            { Month: 'February', Product: 'Tablet Air', Sales: 140, Revenue: 98000, Region: 'East', Category: 'Electronics' },
            { Month: 'March', Product: 'Laptop Pro', Sales: 160, Revenue: 240000, Region: 'North', Category: 'Electronics' },
            { Month: 'March', Product: 'Smartphone X', Sales: 250, Revenue: 200000, Region: 'South', Category: 'Electronics' },
            { Month: 'March', Product: 'Tablet Air', Sales: 130, Revenue: 91000, Region: 'East', Category: 'Electronics' },
            { Month: 'April', Product: 'Laptop Pro', Sales: 170, Revenue: 255000, Region: 'North', Category: 'Electronics' },
            { Month: 'April', Product: 'Smartphone X', Sales: 280, Revenue: 224000, Region: 'South', Category: 'Electronics' },
            { Month: 'April', Product: 'Tablet Air', Sales: 150, Revenue: 105000, Region: 'East', Category: 'Electronics' },
          ],
          fileName: 'sample-sales-data.csv',
          fileSize: 2048,
          rowCount: 12,
        };
      } else if (sampleType === 'weather') {
        sampleData = {
          headers: ['Date', 'Temperature', 'Humidity', 'Rainfall', 'WindSpeed', 'Pressure', 'City'],
          rows: [
            { Date: '2024-01-01', Temperature: 25, Humidity: 60, Rainfall: 0, WindSpeed: 15, Pressure: 1013, City: 'New York' },
            { Date: '2024-01-02', Temperature: 27, Humidity: 65, Rainfall: 2, WindSpeed: 12, Pressure: 1015, City: 'New York' },
            { Date: '2024-01-03', Temperature: 23, Humidity: 70, Rainfall: 5, WindSpeed: 18, Pressure: 1010, City: 'New York' },
            { Date: '2024-01-04', Temperature: 26, Humidity: 58, Rainfall: 0, WindSpeed: 14, Pressure: 1016, City: 'New York' },
            { Date: '2024-01-05', Temperature: 28, Humidity: 62, Rainfall: 1, WindSpeed: 10, Pressure: 1018, City: 'New York' },
            { Date: '2024-01-01', Temperature: 22, Humidity: 55, Rainfall: 0, WindSpeed: 20, Pressure: 1012, City: 'Los Angeles' },
            { Date: '2024-01-02', Temperature: 24, Humidity: 58, Rainfall: 0, WindSpeed: 16, Pressure: 1014, City: 'Los Angeles' },
            { Date: '2024-01-03', Temperature: 21, Humidity: 62, Rainfall: 3, WindSpeed: 22, Pressure: 1009, City: 'Los Angeles' },
            { Date: '2024-01-04', Temperature: 23, Humidity: 53, Rainfall: 0, WindSpeed: 18, Pressure: 1015, City: 'Los Angeles' },
            { Date: '2024-01-05', Temperature: 25, Humidity: 57, Rainfall: 0, WindSpeed: 14, Pressure: 1017, City: 'Los Angeles' },
          ],
          fileName: 'sample-weather-data.csv',
          fileSize: 1536,
          rowCount: 10,
        };
      } else {
        sampleData = {
          headers: ['Country', 'Population', 'GDP', 'Area', 'Continent', 'HDI', 'LifeExpectancy'],
          rows: [
            { Country: 'United States', Population: 331000000, GDP: 21400000, Area: 9834000, Continent: 'North America', HDI: 0.926, LifeExpectancy: 78.9 },
            { Country: 'China', Population: 1440000000, GDP: 14300000, Area: 9597000, Continent: 'Asia', HDI: 0.761, LifeExpectancy: 76.9 },
            { Country: 'Japan', Population: 126000000, GDP: 4900000, Area: 378000, Continent: 'Asia', HDI: 0.919, LifeExpectancy: 84.6 },
            { Country: 'Germany', Population: 83000000, GDP: 3800000, Area: 357000, Continent: 'Europe', HDI: 0.947, LifeExpectancy: 81.3 },
            { Country: 'India', Population: 1380000000, GDP: 2875000, Area: 3287000, Continent: 'Asia', HDI: 0.645, LifeExpectancy: 69.7 },
            { Country: 'United Kingdom', Population: 67000000, GDP: 2827000, Area: 243000, Continent: 'Europe', HDI: 0.932, LifeExpectancy: 81.3 },
            { Country: 'France', Population: 65000000, GDP: 2625000, Area: 551000, Continent: 'Europe', HDI: 0.901, LifeExpectancy: 82.7 },
            { Country: 'Brazil', Population: 212000000, GDP: 1869000, Area: 8516000, Continent: 'South America', HDI: 0.765, LifeExpectancy: 75.9 },
          ],
          fileName: 'sample-population-data.csv',
          fileSize: 1792,
          rowCount: 8,
        };
      }

      setAppState(prev => ({
        ...prev,
        dataSet: sampleData,
        currentStep: 'preview',
        isLoading: false,
        error: null,
      }));
      setUploadStatus('success');
    }, 1000);
  };

  return (
    <div className="space-y-6">
      <div className="text-center">
        <h2 className="text-2xl font-bold mb-2">Upload Your Data</h2>
        <p className="text-muted-foreground mb-2">
          Upload CSV or Excel files to create beautiful, interactive charts
        </p>
        <div className="text-xs text-muted-foreground bg-muted/30 rounded-lg p-3 max-w-2xl mx-auto">
          <strong>Tips for best results:</strong> Ensure your file has clear column headers in the first row,
          avoid merged cells, and remove any summary/footer rows like "Sumber:" or "Total:".
        </div>
      </div>

      <div
        className={cn(
          "border-2 border-dashed rounded-lg p-8 text-center transition-all",
          dragActive && "border-primary bg-primary/5",
          uploadStatus === 'success' && "border-green-500 bg-green-50 dark:bg-green-950",
          uploadStatus === 'error' && "border-red-500 bg-red-50 dark:bg-red-950",
          uploadStatus === 'idle' && "border-muted-foreground/25 hover:border-primary/50"
        )}
        onDragEnter={(e) => { e.preventDefault(); setDragActive(true); }}
        onDragLeave={(e) => { e.preventDefault(); setDragActive(false); }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
      >
        {uploadStatus === 'processing' ? (
          <div className="space-y-3">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-sm text-muted-foreground">Processing file...</p>
          </div>
        ) : uploadStatus === 'success' ? (
          <div className="space-y-3">
            <CheckCircle className="w-12 h-12 text-green-500 mx-auto" />
            <p className="text-green-700 dark:text-green-400 font-medium">
              File uploaded successfully!
            </p>
            <div className="text-sm text-muted-foreground space-y-1">
              <div>{appState.dataSet?.fileName}</div>
              <div>{appState.dataSet?.rowCount} rows • {appState.dataSet?.headers.length} columns</div>
              <div className="text-xs">Data cleaned and ready for visualization</div>
            </div>
          </div>
        ) : uploadStatus === 'error' ? (
          <div className="space-y-3">
            <AlertCircle className="w-12 h-12 text-red-500 mx-auto" />
            <p className="text-red-700 dark:text-red-400 font-medium">Upload failed</p>
            <p className="text-sm text-red-600 dark:text-red-400">{errorMessage}</p>
          </div>
        ) : (
          <div className="space-y-3">
            <Upload className="w-12 h-12 text-muted-foreground mx-auto" />
            <div>
              <p className="text-lg font-medium">Drop your files here</p>
              <p className="text-sm text-muted-foreground">
                or click to browse (CSV, XLSX up to 10MB)
              </p>
            </div>
          </div>
        )}

        <input
          type="file"
          accept=".csv,.xlsx,.xls"
          onChange={handleFileSelect}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          disabled={uploadStatus === 'processing'}
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Button
          variant="outline"
          onClick={() => getSampleData('sales')}
          disabled={uploadStatus === 'processing'}
          className="h-auto p-4 flex flex-col items-center space-y-2"
        >
          <FileText className="w-6 h-6" />
          <div className="text-center">
            <div className="font-medium">Sales Data</div>
            <div className="text-xs text-muted-foreground">Monthly sales by product</div>
          </div>
        </Button>

        <Button
          variant="outline"
          onClick={() => getSampleData('weather')}
          disabled={uploadStatus === 'processing'}
          className="h-auto p-4 flex flex-col items-center space-y-2"
        >
          <FileText className="w-6 h-6" />
          <div className="text-center">
            <div className="font-medium">Weather Data</div>
            <div className="text-xs text-muted-foreground">Temperature & rainfall</div>
          </div>
        </Button>

        <Button
          variant="outline"
          onClick={() => getSampleData('population')}
          disabled={uploadStatus === 'processing'}
          className="h-auto p-4 flex flex-col items-center space-y-2"
        >
          <FileText className="w-6 h-6" />
          <div className="text-center">
            <div className="font-medium">Population Data</div>
            <div className="text-xs text-muted-foreground">Country statistics</div>
          </div>
        </Button>
      </div>
    </div>
  );
}
