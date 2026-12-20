import { Toasty } from '@cloudflare/kumo/components/toast';
import { TooltipProvider } from '@cloudflare/kumo/components/tooltip';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { OverviewPage } from './components/overview/OverviewPage';
import { StandaloneTaskPage } from './components/task/StandaloneTaskPage';
import { useTheme } from './hooks/useTheme';
import { isOverviewRoute, parseTaskRoute } from './lib/routes';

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

  const taskRoute = useMemo(() => parseTaskRoute(pathname), [pathname]);

  if (taskRoute) {
    return (
      <StandaloneTaskPage
        key={`${taskRoute.projectArchived ? '1' : '0'}:${taskRoute.project}:${taskRoute.archived ? '1' : '0'}:${taskRoute.task}`}
        initialRoute={taskRoute}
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
