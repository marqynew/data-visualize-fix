import { AppState } from "@shared/types";
import FileUpload from "../components/FileUpload";
import DataPreview from "../components/DataPreview";
import ChartBuilder from "../components/ChartBuilder";
import ExportPanel from "../components/ExportPanel";

interface HomeProps {
  appState: AppState;
  setAppState: (updater: (prev: AppState) => AppState) => void;
}

export default function Home({ appState, setAppState }: HomeProps) {
  const renderCurrentStep = () => {
    switch (appState.currentStep) {
      case 'upload':
        return <FileUpload appState={appState} setAppState={setAppState} />;
      case 'preview':
        return <DataPreview appState={appState} setAppState={setAppState} />;
      case 'visualize':
        return <ChartBuilder appState={appState} setAppState={setAppState} />;
      case 'export':
        return <ExportPanel appState={appState} setAppState={setAppState} />;
      default:
        return <FileUpload appState={appState} setAppState={setAppState} />;
    }
  };

  return (
    <div className="container mx-auto max-w-6xl">
      {renderCurrentStep()}
    </div>
  );
}
