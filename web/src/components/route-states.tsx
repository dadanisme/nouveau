import { Link } from '@tanstack/react-router';

import { BrandMark } from '@/components/brand-mark';
import { Button } from '@/components/ui/button';
import { copy } from '@/locales';

interface RouteStateProps {
  code?: string;
  title: string;
  body: string;
  children: React.ReactNode;
}

function RouteState({ code, title, body, children }: RouteStateProps) {
  return (
    <div className="flex min-h-full items-center justify-center bg-background px-6 py-12 text-foreground">
      <div className="w-full max-w-sm">
        <BrandMark className="mb-8" />
        {code && <p className="text-sm font-medium text-primary-strong tabular-nums">{code}</p>}
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1.5 text-muted-foreground">{body}</p>
        <div className="mt-6 flex flex-wrap gap-2">{children}</div>
      </div>
    </div>
  );
}

/** Rendered for any URL that matches no route. `/` redirects to the login page without a session. */
export function NotFoundState() {
  return (
    <RouteState code="404" title={copy.notFound.title} body={copy.notFound.body}>
      <Button size="lg" asChild>
        <Link to="/">{copy.notFound.action}</Link>
      </Button>
    </RouteState>
  );
}

interface ErrorStateProps {
  onRetry: () => void;
}

/** Rendered when a route throws while loading or rendering. */
export function ErrorState({ onRetry }: ErrorStateProps) {
  return (
    <RouteState title={copy.routeError.title} body={copy.routeError.body}>
      <Button size="lg" onClick={onRetry}>
        {copy.routeError.retry}
      </Button>
      <Button size="lg" variant="outline" asChild>
        <Link to="/">{copy.routeError.action}</Link>
      </Button>
    </RouteState>
  );
}
