import { Toasty } from '@cloudflare/kumo/components/toast';
import { TooltipProvider } from '@cloudflare/kumo/components/tooltip';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { OverviewPage } from './components/overview/OverviewPage';
import { StandaloneTaskPage } from './components/task/StandaloneTaskPage';
import { useTheme } from './hooks/useTheme';
import { isOverviewRoute, parseDetailRoute } from './lib/routes';

function AppRoutes() {
  const { isDark, toggleTheme } = useTheme();
  const [pathname, setPathname] = useState(() => window.location.pathname);

  useEffect(() => {
    const onPopState = () => {
      setPathname(window.location.pathname);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextPath: string) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState(null, '', nextPath);
    }
    setPathname(nextPath);
  }, []);

  const detailRoute = useMemo(() => parseDetailRoute(pathname), [pathname]);

  if (detailRoute) {
    return (
      <StandaloneTaskPage
        key={`${detailRoute.kind}:${detailRoute.projectArchived ? '1' : '0'}:${detailRoute.project}:${detailRoute.archived ? '1' : '0'}:${detailRoute.slug}`}
        initialRoute={detailRoute}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onNavigate={navigate}
      />
    );
  }

  if (isOverviewRoute(pathname)) {
    return <OverviewPage isDark={isDark} onToggleTheme={toggleTheme} />;
  }

  return <OverviewPage isDark={isDark} onToggleTheme={toggleTheme} />;
}

export function App() {
  return (
    <TooltipProvider>
      <Toasty>
        <AppRoutes />
      </Toasty>
    </TooltipProvider>
  );
}
