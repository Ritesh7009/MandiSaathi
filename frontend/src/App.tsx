import React, { Suspense, lazy, useLayoutEffect } from 'react';
import { BrowserRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { LanguageProvider, useLanguage, ALL_RECOGNIZED_LANGUAGES, type Language } from './context/LanguageContext';
import { NetworkProvider } from './context/NetworkContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { AstryxRootProvider, useCommandSpotlight } from './components/AstryxRootProvider';
import { Header } from './components/Header';
import { MobileBottomNav } from './components/MobileBottomNav';
import { Footer } from './components/Footer';
import { PwaInstallPrompt } from './components/PwaInstallPrompt';
import { LoadingSpinner } from './components/LoadingSpinner';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TransitionPanel } from './components/ui/MotionPrimitives';
import { useWebCmdPage } from './services/webcmdBridge';
import { Home } from './pages/Home';
import { PriceIntelligence } from './pages/PriceIntelligence';
import { MandiComparison } from './pages/MandiComparison';
import { CropEncyclopedia } from './pages/CropEncyclopedia';
import { More } from './pages/More';

const NotFound = lazy(() => import('./pages/NotFound').then((m) => ({ default: m.NotFound })));
const LegalDisclosures = lazy(() =>
  import('./pages/LegalDisclosures').then((m) => ({ default: m.LegalDisclosures }))
);
const ServiceNavigator = lazy(() =>
  import('./pages/ServiceNavigator').then((m) => ({ default: m.ServiceNavigator }))
);
const MyCases = lazy(() =>
  import('./pages/MyCases').then((m) => ({ default: m.MyCases }))
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      staleTime: 1000 * 60 * 2,
      refetchOnWindowFocus: false,
    },
  },
});

const ALLOWED_LANG_CODES = ALL_RECOGNIZED_LANGUAGES.map((l) => l.code);

const AppShell: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { language, setLanguage, fontSize, setFontSize } = useLanguage();
  const { theme, setTheme } = useTheme();
  const { openSpotlight } = useCommandSpotlight();

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [location.pathname, location.search]);

  useWebCmdPage({
    scope: 'global',
    page: 'shell',
    path: location.pathname,
    title: 'MandiSaathi Shell',
    tools: [
      {
        name: 'navigate_to_page',
        description:
          'Navigate to any MandiSaathi route (/, /prices, /compare, /crops, /service, /cases, /schemes, /complaints, /settings, /more, /privacy, /terms, /disclosures) optionally with query parameters.',
        inputSchema: {
          type: 'object',
          properties: {
            path: {
              type: 'string',
              description:
                'Target path, e.g. /, /prices?commodity=WHEAT, /compare?commodity=CUMIN, /crops?season=Rabi, /service, /cases, /schemes, /complaints, /settings, /privacy, /terms, /disclosures',
            },
          },
          required: ['path'],
        },
        execute: ({ path }) => {
          const raw = String(path || '/').trim();
          const safePath = raw.startsWith('/') ? raw : `/${raw}`;
          navigate(safePath);
          return { navigatedTo: safePath };
        },
      },
      {
        name: 'set_language',
        description: `Switch MandiSaathi display and voice language (${ALLOWED_LANG_CODES.join(', ')}).`,
        inputSchema: {
          type: 'object',
          properties: {
            language: { type: 'string', enum: ALLOWED_LANG_CODES },
          },
          required: ['language'],
        },
        execute: ({ language: nextLang }) => {
          const code = String(nextLang || '').trim().toLowerCase() as Language;
          if (!ALLOWED_LANG_CODES.includes(code)) {
            return { error: `Unsupported language "${code}". Supported: ${ALLOWED_LANG_CODES.join(', ')}` };
          }
          setLanguage(code);
          return { language: code };
        },
      },
      {
        name: 'set_theme',
        description: 'Switch display theme between light (daylight) and dark (obsidian).',
        inputSchema: {
          type: 'object',
          properties: {
            theme: { type: 'string', enum: ['light', 'dark'] },
          },
          required: ['theme'],
        },
        execute: ({ theme: nextTheme }) => {
          const mode = nextTheme === 'dark' ? 'dark' : 'light';
          setTheme(mode);
          return { theme: mode };
        },
      },
      {
        name: 'toggle_font_size',
        description: 'Set or toggle high-visibility text scale (normal or large).',
        inputSchema: {
          type: 'object',
          properties: {
            fontSize: { type: 'string', enum: ['normal', 'large'] },
          },
        },
        execute: ({ fontSize: nextSize }) => {
          const target =
            nextSize === 'large' || nextSize === 'normal'
              ? nextSize
              : fontSize === 'normal'
              ? 'large'
              : 'normal';
          setFontSize(target);
          return { fontSize: target };
        },
      },
      {
        name: 'open_command_palette',
        description: 'Open the global MandiSaathi quick search / command spotlight.',
        inputSchema: { type: 'object', properties: {} },
        execute: () => {
          openSpotlight();
          return { opened: true };
        },
      },
      {
        name: 'get_page_context',
        description: 'Return current active route, page state, available selectors, and tools.',
        inputSchema: { type: 'object', properties: {} },
        annotations: { readOnlyHint: true },
        execute: () => {
          const snapshot = window.__WEBCMD__?.getPageContext();
          return {
            ...(snapshot || {}),
            preferences: { language, theme, fontSize },
          };
        },
      },
    ],
  });

  return (
    <div className="flex flex-col min-h-[100dvh] bg-canvas font-sans text-ink">
      <Header />

      <main
        id="main-content"
        data-webcmd-ready="true"
        data-webcmd-route={location.pathname}
        className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-20 md:pb-6"
      >
        <ErrorBoundary key={location.pathname}>
          <TransitionPanel activeKey={location.pathname}>
            <Suspense fallback={<LoadingSpinner />}>
              <Routes location={location}>
                <Route path="/" element={<Home />} />
                <Route path="/prices" element={<PriceIntelligence />} />
                <Route path="/compare" element={<MandiComparison />} />
                <Route path="/crops" element={<CropEncyclopedia />} />
                <Route path="/service" element={<ServiceNavigator />} />
                <Route path="/cases" element={<MyCases />} />
                <Route path="/more" element={<More />} />

                {/* Backward-compatible deep links */}
                <Route path="/assistant" element={<Home />} />
                <Route path="/voice" element={<Home />} />
                <Route path="/schemes" element={<More defaultTab="schemes" />} />
                <Route path="/complaints" element={<More defaultTab="complaints" />} />
                <Route path="/settings" element={<More defaultTab="settings" />} />
                <Route path="/privacy" element={<LegalDisclosures />} />
                <Route path="/terms" element={<LegalDisclosures />} />
                <Route path="/disclosures" element={<LegalDisclosures />} />

                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </TransitionPanel>
        </ErrorBoundary>
      </main>

      <Footer />
      <MobileBottomNav />
      <PwaInstallPrompt />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <NetworkProvider>
            <LanguageProvider>
              <BrowserRouter>
              <AstryxRootProvider>
                <AppShell />
                </AstryxRootProvider>
            </BrowserRouter>
            </LanguageProvider>
          </NetworkProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </MotionConfig>
  );
};
