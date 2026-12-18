import { Analytics } from "@vercel/analytics/react";
import { Suspense, lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { GlobalIconTooltips } from "./components/GlobalIconTooltips";
import { Navbar } from "./components/Navbar";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ReactionsProvider } from "./context/ReactionsContext";
import { DiscoverPage } from "./pages/DiscoverPage";

const AccountPage = lazy(() =>
  import("./pages/AccountPage").then((m) => ({ default: m.AccountPage }))
);
const AuthPage = lazy(() =>
  import("./pages/AuthPage").then((m) => ({ default: m.AuthPage }))
);
const CharacterDetailPage = lazy(() =>
  import("./pages/CharacterDetailPage").then((m) => ({ default: m.CharacterDetailPage }))
);
const CharacterStudioPage = lazy(() =>
  import("./pages/CharacterStudioPage").then((m) => ({ default: m.CharacterStudioPage }))
);
const ChatPage = lazy(() =>
  import("./pages/ChatPage").then((m) => ({ default: m.ChatPage }))
);
const ImportBookPage = lazy(() =>
  import("./pages/ImportBookPage").then((m) => ({ default: m.ImportBookPage }))
);
const LegalPage = lazy(() =>
  import("./pages/LegalPage").then((m) => ({ default: m.LegalPage }))
);
const MyLibraryPage = lazy(() =>
  import("./pages/MyLibraryPage").then((m) => ({ default: m.MyLibraryPage }))
);
const PlaythroughReaderPage = lazy(() =>
  import("./pages/PlaythroughReaderPage").then((m) => ({ default: m.PlaythroughReaderPage }))
);
const PlaythroughsPage = lazy(() =>
  import("./pages/PlaythroughsPage").then((m) => ({ default: m.PlaythroughsPage }))
);
const PricingPage = lazy(() =>
  import("./pages/PricingPage").then((m) => ({ default: m.PricingPage }))
);
const StoriesDiscoverPage = lazy(() =>
  import("./pages/StoriesDiscoverPage").then((m) => ({ default: m.StoriesDiscoverPage }))
);
const StoryCastingLobbyPage = lazy(() =>
  import("./pages/StoryCastingLobbyPage").then((m) => ({ default: m.StoryCastingLobbyPage }))
);
const StoryStudioPage = lazy(() =>
  import("./pages/StoryStudioPage").then((m) => ({ default: m.StoryStudioPage }))
);

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-sm text-zinc-400">
        Loading Lunafable AI...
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
        <Suspense
          fallback={
            <div className="flex min-h-[50vh] items-center justify-center text-sm text-zinc-400">
              Loading Lunafable AI...
            </div>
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
        </Suspense>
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
          <Analytics />
        </ReactionsProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
