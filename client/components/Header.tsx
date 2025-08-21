import { Moon, Sun, BarChart3 } from "lucide-react";
import { Button } from "./ui/button";
import { AppState } from "@shared/types";

interface HeaderProps {
  appState: AppState;
  setAppState: (updater: (prev: AppState) => AppState) => void;
}

export default function Header({ appState, setAppState }: HeaderProps) {
  const toggleTheme = () => {
    setAppState(prev => ({ ...prev, isDarkMode: !prev.isDarkMode }));
  };

  return (
    <header className="border-b bg-card/50 backdrop-blur-sm sticky top-0 z-50">
      <div className="container mx-auto px-4 h-16 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg flex items-center justify-center">
            <BarChart3 className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
              ChartCraft
            </h1>
            <p className="text-xs text-muted-foreground">Data Visualization Studio</p>
          </div>
        </div>

        <div className="flex items-center space-x-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            className="relative"
          >
            <Sun className="h-4 w-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
            <Moon className="absolute h-4 w-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
            <span className="sr-only">Toggle theme</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
