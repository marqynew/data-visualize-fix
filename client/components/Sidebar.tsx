import { Upload, Table, BarChart, Download, Settings, FileText } from "lucide-react";
import { cn } from "@/lib/utils";
import { AppState } from "@shared/types";

interface SidebarProps {
  appState: AppState;
  setAppState: (updater: (prev: AppState) => AppState) => void;
}

const steps = [
  { id: 'upload', label: 'Upload Data', icon: Upload, description: 'Import CSV/XLSX files' },
  { id: 'preview', label: 'Preview & Clean', icon: Table, description: 'Review and clean data' },
  { id: 'visualize', label: 'Create Charts', icon: BarChart, description: 'Build visualizations' },
  { id: 'export', label: 'Export Results', icon: Download, description: 'Download charts & data' },
] as const;

export default function Sidebar({ appState, setAppState }: SidebarProps) {
  const handleStepChange = (step: typeof appState.currentStep) => {
    // Only allow navigation if data is available or going to upload
    if (step === 'upload' || appState.dataSet) {
      setAppState(prev => ({ ...prev, currentStep: step }));
    }
  };

  return (
    <aside className="w-64 border-r bg-card/30 backdrop-blur-sm">
      <div className="p-6">
        <nav className="space-y-2">
          {steps.map((step) => {
            const isActive = appState.currentStep === step.id;
            const isDisabled = step.id !== 'upload' && !appState.dataSet;
            const Icon = step.icon;

            return (
              <button
                key={step.id}
                onClick={() => handleStepChange(step.id)}
                disabled={isDisabled}
                className={cn(
                  "w-full flex items-center space-x-3 px-3 py-3 rounded-lg text-left transition-all",
                  "hover:bg-accent/50 focus:outline-none focus:ring-2 focus:ring-ring",
                  isActive && "bg-primary text-primary-foreground shadow-md",
                  isDisabled && "opacity-50 cursor-not-allowed hover:bg-transparent"
                )}
              >
                <Icon className="w-5 h-5 flex-shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="font-medium truncate">{step.label}</div>
                  <div className={cn(
                    "text-xs truncate",
                    isActive ? "text-primary-foreground/80" : "text-muted-foreground"
                  )}>
                    {step.description}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>

        <div className="mt-8 pt-6 border-t">
          <div className="space-y-2">
            <button className="w-full flex items-center space-x-3 px-3 py-2 rounded-lg text-left hover:bg-accent/50 transition-colors">
              <FileText className="w-4 h-4" />
              <span className="text-sm">Sample Data</span>
            </button>
            <button className="w-full flex items-center space-x-3 px-3 py-2 rounded-lg text-left hover:bg-accent/50 transition-colors">
              <Settings className="w-4 h-4" />
              <span className="text-sm">Settings</span>
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
