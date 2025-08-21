import { BrowserRouter, Routes, Route } from "react-router-dom";
import { useState, useEffect } from "react";
import { AppState } from "@shared/types";
import Layout from "./components/Layout";
import Home from "./pages/Home";
import NotFound from "./pages/NotFound";

const initialAppState: AppState = {
  currentStep: 'upload',
  dataSet: null,
  chartConfig: {
    type: 'bar',
    xColumn: '',
    yColumn: '',
    title: 'My Chart',
    colors: ['#3B82F6', '#EF4444', '#10B981', '#F59E0B', '#8B5CF6'],
    showGrid: true,
    showLegend: true,
    aggregation: 'sum',
  },
  exportSettings: {
    format: 'pdf',
    quality: 'medium',
    includeChart: true,
    includeData: true,
    pageLayout: 'portrait',
  },
  isDarkMode: false,
  isLoading: false,
  error: null,
};

export default function App() {
  const [appState, setAppState] = useState<AppState>(initialAppState);

  // Load theme preference from localStorage
  useEffect(() => {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark' || (!savedTheme && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
      setAppState(prev => ({ ...prev, isDarkMode: true }));
      document.documentElement.classList.add('dark');
    }
  }, []);

  // Apply theme changes
  useEffect(() => {
    if (appState.isDarkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [appState.isDarkMode]);

  return (
    <BrowserRouter>
      <Layout appState={appState} setAppState={setAppState}>
        <Routes>
          <Route path="/" element={<Home appState={appState} setAppState={setAppState} />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}
