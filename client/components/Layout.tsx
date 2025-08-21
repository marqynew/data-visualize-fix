import { ReactNode } from "react";
import { AppState } from "@shared/types";
import Header from "./Header";
import Sidebar from "./Sidebar";

interface LayoutProps {
  children: ReactNode;
  appState: AppState;
  setAppState: (updater: (prev: AppState) => AppState) => void;
}

export default function Layout({ children, appState, setAppState }: LayoutProps) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header appState={appState} setAppState={setAppState} />
      <div className="flex">
        <Sidebar appState={appState} setAppState={setAppState} />
        <main className="flex-1 p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
