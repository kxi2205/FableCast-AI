import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { GlobalIconTooltips } from "./components/GlobalIconTooltips";
import { Navbar } from "./components/Navbar";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ReactionsProvider } from "./context/ReactionsContext";
import { AccountPage } from "./pages/AccountPage";
import { AuthPage } from "./pages/AuthPage";
import { CharacterDetailPage } from "./pages/CharacterDetailPage";
import { CharacterStudioPage } from "./pages/CharacterStudioPage";
import { ChatPage } from "./pages/ChatPage";
import { DiscoverPage } from "./pages/DiscoverPage";
import { ImportBookPage } from "./pages/ImportBookPage";
import { LegalPage } from "./pages/LegalPage";
import { MyLibraryPage } from "./pages/MyLibraryPage";
import { PlaythroughReaderPage } from "./pages/PlaythroughReaderPage";
import { PlaythroughsPage } from "./pages/PlaythroughsPage";
import { PricingPage } from "./pages/PricingPage";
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
  const location = useLocation();
  const isLockedViewport =
    location.pathname.startsWith("/chat/") ||
    location.pathname.startsWith("/stories/edit/") ||
    location.pathname.startsWith("/stories/import");

  return (
    <div
      className={
        isLockedViewport
          ? "flex h-[100dvh] flex-col overflow-hidden text-zinc-100"
          : "min-h-screen text-zinc-100"
      }
    >
      <Navbar />
      <GlobalIconTooltips />
      <div
        className={
          isLockedViewport
            ? "min-h-0 flex-1 overflow-hidden md:pl-[78px]"
            : "pb-6 md:pl-[78px]"
        }
      >
        <Routes>
          <Route path="/" element={<DiscoverPage />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/characters/:id" element={<CharacterDetailPage />} />
          <Route path="/stories" element={<StoriesDiscoverPage />} />
          <Route path="/stories/:id" element={<StoryCastingLobbyPage />} />
          <Route path="/playthroughs" element={<PlaythroughsPage />} />
          <Route path="/playthroughs/:id" element={<PlaythroughReaderPage />} />
          <Route path="/plus" element={<PricingPage />} />
          <Route path="/privacy" element={<LegalPage doc="privacy" />} />
          <Route path="/terms" element={<LegalPage doc="terms" />} />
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
            path="/account"
            element={
              <ProtectedRoute>
                <AccountPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/personas"
            element={<Navigate to="/account?tab=personas" replace />}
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
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ReactionsProvider>
          <AppRoutes />
        </ReactionsProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
