import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Navbar } from "./components/Navbar";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { AuthPage } from "./pages/AuthPage";
import { CharacterDetailPage } from "./pages/CharacterDetailPage";
import { CharacterStudioPage } from "./pages/CharacterStudioPage";
import { ChatPage } from "./pages/ChatPage";
import { DiscoverPage } from "./pages/DiscoverPage";
import { ImportBookPage } from "./pages/ImportBookPage";
import { MyLibraryPage } from "./pages/MyLibraryPage";
import { PersonasPage } from "./pages/PersonasPage";
import { StoriesDiscoverPage } from "./pages/StoriesDiscoverPage";
import { StoryCastingLobbyPage } from "./pages/StoryCastingLobbyPage";
import { StoryStudioPage } from "./pages/StoryStudioPage";

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-sm text-zinc-400">
        Loading Fablecast AI...
      </div>
    );
  }
  if (!user) return <Navigate to="/auth" replace />;
  return <>{children}</>;
}

function AppRoutes() {
  return (
    <div className="min-h-screen bg-[#09090f] text-zinc-100">
      <Navbar />
      <Routes>
        <Route path="/" element={<DiscoverPage />} />
        <Route path="/auth" element={<AuthPage />} />
        <Route path="/characters/:id" element={<CharacterDetailPage />} />
        <Route path="/stories" element={<StoriesDiscoverPage />} />
        <Route path="/stories/:id" element={<StoryCastingLobbyPage />} />
        <Route
          path="/stories/new"
          element={
            <ProtectedRoute>
              <StoryStudioPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/stories/import"
          element={
            <ProtectedRoute>
              <ImportBookPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/stories/edit/:id"
          element={
            <ProtectedRoute>
              <StoryStudioPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/studio/new"
          element={
            <ProtectedRoute>
              <CharacterStudioPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/studio/edit/:id"
          element={
            <ProtectedRoute>
              <CharacterStudioPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/chat/:sessionId"
          element={
            <ProtectedRoute>
              <ChatPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/personas"
          element={
            <ProtectedRoute>
              <PersonasPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/library"
          element={
            <ProtectedRoute>
              <MyLibraryPage />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
