import { useState, useMemo } from "react";
import { AppState, DataRow } from "@shared/types";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
import { ChevronLeft, ChevronRight, Search, Trash2, Play, BarChart, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface DataPreviewProps {
  appState: AppState;
  setAppState: (updater: (prev: AppState) => AppState) => void;
}

const ROWS_PER_PAGE = 20;

export default function DataPreview({ appState, setAppState }: DataPreviewProps) {
  const [currentPage, setCurrentPage] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortColumn, setSortColumn] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  const { dataSet } = appState;
  
  if (!dataSet) return null;

  const filteredAndSortedData = useMemo(() => {
    let data = [...dataSet.rows];

    // Apply search filter
    if (searchTerm) {
      data = data.filter(row =>
        Object.values(row).some(value =>
          String(value).toLowerCase().includes(searchTerm.toLowerCase())
        )
      );
    }

    // Apply sorting
    if (sortColumn) {
      data.sort((a, b) => {
        const aVal = a[sortColumn];
        const bVal = b[sortColumn];
        
        if (aVal === null || aVal === undefined) return 1;
        if (bVal === null || bVal === undefined) return -1;
        
        let comparison = 0;
        if (typeof aVal === 'number' && typeof bVal === 'number') {
          comparison = aVal - bVal;
        } else {
          comparison = String(aVal).localeCompare(String(bVal));
        }
        
        return sortDirection === 'desc' ? -comparison : comparison;
      });
    }

    return data;
  }, [dataSet.rows, searchTerm, sortColumn, sortDirection]);

  const paginatedData = useMemo(() => {
    const start = currentPage * ROWS_PER_PAGE;
    return filteredAndSortedData.slice(start, start + ROWS_PER_PAGE);
  }, [filteredAndSortedData, currentPage]);

  const totalPages = Math.ceil(filteredAndSortedData.length / ROWS_PER_PAGE);

  const handleSort = (column: string) => {
    if (sortColumn === column) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortColumn(column);
      setSortDirection('asc');
    }
  };

  const [isProcessing, setIsProcessing] = useState(false);
  const [lastAction, setLastAction] = useState<string | null>(null);

  const handleDeleteColumn = (column: string) => {
    if (!dataSet) return;
    setAppState(prev => {
      if (!prev.dataSet) return prev;
      const newHeaders = prev.dataSet.headers.filter(h => h !== column);
      const newRows = prev.dataSet.rows.map(row => {
        const { [column]: _omit, ...rest } = row;
        return rest as DataRow;
      });
      return {
        ...prev,
        dataSet: {
          ...prev.dataSet,
          headers: newHeaders,
          rows: newRows,
        }
      };
    });
    setLastAction(`Removed column: ${column}`);
    setTimeout(() => setLastAction(null), 3000);
  };

  const handleDeleteRow = (rowToDelete: DataRow) => {
    if (!dataSet) return;
    setAppState(prev => {
      if (!prev.dataSet) return prev;
      const newRows = prev.dataSet.rows.filter(r => r !== rowToDelete);
      const next = {
        ...prev,
        dataSet: {
          ...prev.dataSet,
          rows: newRows,
          rowCount: newRows.length,
        }
      };
      return next;
    });
    // Adjust pagination if needed
    const newTotal = filteredAndSortedData.length - 1;
    const maxPage = Math.max(0, Math.ceil(newTotal / ROWS_PER_PAGE) - 1);
    if (currentPage > maxPage) setCurrentPage(maxPage);
    setLastAction('Removed 1 row');
    setTimeout(() => setLastAction(null), 3000);
  };

  const removeEmptyRows = async () => {
    if (!dataSet || !dataSet.rows) return;

    setIsProcessing(true);
    try {
      // Count empty rows before cleaning
      const emptyRowsBefore = dataSet.rows.filter(row =>
        !Object.values(row).some(value => value !== null && value !== undefined && value !== '')
      ).length;

      const cleanedRows = dataSet.rows.filter(row =>
        Object.values(row).some(value => value !== null && value !== undefined && value !== '')
      );

      setAppState(prev => ({
        ...prev,
        dataSet: prev.dataSet ? {
          ...prev.dataSet,
          rows: cleanedRows,
          rowCount: cleanedRows.length,
        } : null,
      }));

      setLastAction(`Removed ${emptyRowsBefore} empty rows`);

      // Reset current page if needed
      if (currentPage >= Math.ceil(cleanedRows.length / ROWS_PER_PAGE)) {
        setCurrentPage(0);
      }
    } catch (error) {
      console.error('Error removing empty rows:', error);
      setLastAction('Error removing empty rows');
    } finally {
      setIsProcessing(false);
      setTimeout(() => setLastAction(null), 3000);
    }
  };

  const detectDataTypes = async () => {
    if (!dataSet || !dataSet.rows) return;

    setIsProcessing(true);
    try {
      // Enhanced data type detection and conversion
      const convertedRows = dataSet.rows.map(row => {
        const newRow: DataRow = {};

        Object.entries(row).forEach(([key, value]) => {
          if (value === null || value === undefined || value === '') {
            newRow[key] = null;
          } else {
            const stringValue = String(value).trim();

            // Enhanced number detection for Indonesian format
            // Indonesian format: 1.234.567,89 or 1234,89
            if (stringValue.match(/^[\d.]*,\d{1,4}$/)) {
              const indonesianNumber = stringValue.replace(/\./g, '').replace(',', '.');
              const parsed = Number(indonesianNumber);
              newRow[key] = !isNaN(parsed) ? parsed : stringValue;
            }
            // International format: 1,234,567.89 or 1234.89
            else if (stringValue.match(/^[\d,]*\.?\d*$/) && !isNaN(Number(stringValue.replace(/,/g, '')))) {
              const internationalNumber = stringValue.replace(/,/g, '');
              newRow[key] = Number(internationalNumber);
            }
            // Simple integer
            else if (stringValue.match(/^\d+$/)) {
              newRow[key] = Number(stringValue);
            }
            // Keep as string
            else {
              newRow[key] = stringValue;
            }
          }
        });

        return newRow;
      });

      setAppState(prev => ({
        ...prev,
        dataSet: prev.dataSet ? {
          ...prev.dataSet,
          rows: convertedRows,
        } : null,
      }));

      setLastAction('Data types detected and converted');
    } catch (error) {
      console.error('Error detecting data types:', error);
      setLastAction('Error detecting data types');
    } finally {
      setIsProcessing(false);
      setTimeout(() => setLastAction(null), 3000);
    }
  };

  const removeDuplicateRows = async () => {
    if (!dataSet || !dataSet.rows) return;

    setIsProcessing(true);
    try {
      const uniqueRows = dataSet.rows.filter((row, index, self) => {
        return index === self.findIndex(r => JSON.stringify(r) === JSON.stringify(row));
      });

      const duplicatesRemoved = dataSet.rows.length - uniqueRows.length;

      setAppState(prev => ({
        ...prev,
        dataSet: prev.dataSet ? {
          ...prev.dataSet,
          rows: uniqueRows,
          rowCount: uniqueRows.length,
        } : null,
      }));

      setLastAction(`Removed ${duplicatesRemoved} duplicate rows`);

      if (currentPage >= Math.ceil(uniqueRows.length / ROWS_PER_PAGE)) {
        setCurrentPage(0);
      }
    } catch (error) {
      console.error('Error removing duplicates:', error);
      setLastAction('Error removing duplicates');
    } finally {
      setIsProcessing(false);
      setTimeout(() => setLastAction(null), 3000);
    }
  };

  const proceedToVisualization = () => {
    setAppState(prev => ({ ...prev, currentStep: 'visualize' }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold">Data Preview</h2>
          <p className="text-muted-foreground">
            {dataSet.fileName} • {filteredAndSortedData.length} rows • {dataSet.headers.length} columns
          </p>
        </div>
        
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={removeEmptyRows}
            disabled={isProcessing}
          >
            {isProcessing ? (
              <div className="w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin mr-2" />
            ) : (
              <Trash2 className="w-3 h-3 mr-2" />
            )}
            Remove Empty
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={removeDuplicateRows}
            disabled={isProcessing}
          >
            {isProcessing ? (
              <div className="w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin mr-2" />
            ) : (
              <Trash2 className="w-3 h-3 mr-2" />
            )}
            Remove Duplicates
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={detectDataTypes}
            disabled={isProcessing}
          >
            {isProcessing ? (
              <div className="w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin mr-2" />
            ) : (
              <Play className="w-3 h-3 mr-2" />
            )}
            Auto-Type
          </Button>
          <Button onClick={proceedToVisualization}>
            <BarChart className="w-4 h-4 mr-2" />
            Create Charts
          </Button>
        </div>

        {/* Action feedback */}
        {lastAction && (
          <div className="bg-green-50 dark:bg-green-950/20 text-green-700 dark:text-green-400 px-3 py-2 rounded-lg text-sm">
            ✓ {lastAction}
          </div>
        )}
      </div>

      {/* Search and Stats */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
          <Input
            placeholder="Search data..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>
        <div className="text-sm text-muted-foreground flex items-center">
          Showing {Math.min(ROWS_PER_PAGE, filteredAndSortedData.length)} of {filteredAndSortedData.length} rows
        </div>
      </div>

      {/* Data Table */}
      <div className="border rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[72px]">Actions</TableHead>
                {dataSet.headers.map((header) => (
                  <TableHead
                    key={header}
                    className="cursor-pointer hover:bg-muted/50 select-none"
                    onClick={() => handleSort(header)}
                  >
                    <div className="flex items-center space-x-2">
                      <span>{header}</span>
                      <button
                        type="button"
                        className="text-muted-foreground hover:text-red-600"
                        onClick={(e) => { e.stopPropagation(); handleDeleteColumn(header); }}
                        aria-label={`Remove column ${header}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                      {sortColumn === header && (
                        <span className="text-xs">
                          {sortDirection === 'asc' ? '↑' : '↓'}
                        </span>
                      )}
                    </div>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedData.map((row, index) => (
                <TableRow key={index}>
                  <TableCell className="w-[72px]">
                    <button
                      type="button"
                      className="inline-flex items-center px-2 py-1 text-xs rounded border hover:bg-red-50 dark:hover:bg-red-950/20"
                      onClick={() => handleDeleteRow(row)}
                    >
                      <Trash2 className="w-3 h-3 mr-1" />
                      Delete
                    </button>
                  </TableCell>
                  {dataSet.headers.map((header) => (
                    <TableCell key={header} className="max-w-xs truncate">
                      <span className={cn(
                        row[header] === null || row[header] === undefined || row[header] === '' 
                          ? "text-muted-foreground italic" 
                          : ""
                      )}>
                        {row[header] === null || row[header] === undefined || row[header] === '' 
                          ? '(empty)' 
                          : String(row[header])
                        }
                      </span>
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCurrentPage(prev => Math.max(0, prev - 1))}
            disabled={currentPage === 0}
          >
            <ChevronLeft className="w-4 h-4 mr-1" />
            Previous
          </Button>
          
          <div className="flex items-center space-x-2">
            <span className="text-sm text-muted-foreground">
              Page {currentPage + 1} of {totalPages}
            </span>
          </div>
          
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCurrentPage(prev => Math.min(totalPages - 1, prev + 1))}
            disabled={currentPage === totalPages - 1}
          >
            Next
            <ChevronRight className="w-4 h-4 ml-1" />
          </Button>
        </div>
      )}

      {/* Data Summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-card/50 rounded-lg p-4">
          <div className="text-2xl font-bold">{dataSet.rowCount}</div>
          <div className="text-sm text-muted-foreground">Total Rows</div>
        </div>
        <div className="bg-card/50 rounded-lg p-4">
          <div className="text-2xl font-bold">{dataSet.headers.length}</div>
          <div className="text-sm text-muted-foreground">Columns</div>
        </div>
        <div className="bg-card/50 rounded-lg p-4">
          <div className="text-2xl font-bold">{Math.round(dataSet.fileSize / 1024)}KB</div>
          <div className="text-sm text-muted-foreground">File Size</div>
        </div>
        <div className="bg-card/50 rounded-lg p-4">
          <div className="text-2xl font-bold">
            {dataSet.rows.filter(row => 
              Object.values(row).some(val => val === null || val === undefined || val === '')
            ).length}
          </div>
          <div className="text-sm text-muted-foreground">Empty Rows</div>
        </div>
      </div>
    </div>
  );
}
