/**
 * Optional, privacy-safe product analytics, session replay, error tracking (PostHog)
 * and optional Sentry error monitoring.
 *
 * SDKs are lazy-loaded only when their environment keys are configured.
 */

type EventProps = Record<string, string | number | boolean | null | undefined>;

declare global {
  interface Window {
    IEAFL_TELEMETRY?: {
      trackEvent: (name: string, properties?: EventProps) => void;
      captureAppError: (error: unknown, context?: EventProps) => void;
    };
  }
}

const POSTHOG_KEY = String(import.meta.env.VITE_POSTHOG_KEY ?? '').trim();
const POSTHOG_HOST =
  String(import.meta.env.VITE_POSTHOG_HOST ?? 'https://us.i.posthog.com').trim() ||
  'https://us.i.posthog.com';
const SENTRY_DSN = String(import.meta.env.VITE_SENTRY_DSN ?? '').trim();

let posthogClient: typeof import('posthog-js').default | null = null;
let sentryClient: typeof import('@sentry/browser') | null = null;
let initStarted = false;

export function isPostHogConfigured(): boolean {
  return POSTHOG_KEY.length > 0;
}

export function isSentryConfigured(): boolean {
  return SENTRY_DSN.length > 0;
}

export function initTelemetry(): void {
  if (initStarted || typeof window === 'undefined') return;
  initStarted = true;

  window.IEAFL_TELEMETRY = { trackEvent, captureAppError };

  if (!POSTHOG_KEY) {
    if (import.meta.env.DEV) {
      console.error(
        'VITE_POSTHOG_KEY variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once VITE_POSTHOG_KEY is configured'
      );
    }
  } else {
    void import('posthog-js')
      .then(({ default: posthog }) => {
        posthog.init(POSTHOG_KEY, {
          api_host: POSTHOG_HOST,
          person_profiles: 'identified_only',
          respect_dnt: true,
          autocapture: true,
          capture_pageview: true,
          capture_pageleave: true,
          capture_exceptions: true,
          disable_session_recording: false,
          session_recording: {
            // Privacy-first defaults for student-facing screens
            maskAllInputs: true,
            maskTextSelector: '*',
          },
        });
        posthogClient = posthog;
      })
      .catch(() => {
        // Never disrupt the app if analytics fails to load
      });
  }

  if (SENTRY_DSN) {
    void import('@sentry/browser')
      .then((Sentry) => {
        Sentry.init({
          dsn: SENTRY_DSN,
          environment: import.meta.env.MODE,
          tracesSampleRate: 0.1,
        });
        sentryClient = Sentry;
      })
      .catch(() => {
        // Never disrupt the app if error reporting fails to load
      });
  }
}

export function trackEvent(name: string, properties?: EventProps): void {
  if (!posthogClient) return;
  try {
    posthogClient.capture(name, properties);
  } catch {
    // ignore
  }
}

export function identifyLearner(uid: string, traits?: EventProps): void {
  if (posthogClient) {
    try {
      posthogClient.identify(uid, traits);
    } catch {
      // ignore
    }
  }
  if (sentryClient) {
    try {
      sentryClient.setUser({ id: uid });
    } catch {
      // ignore
    }
  }
}

export function resetLearner(): void {
  if (posthogClient) {
    try {
      posthogClient.reset();
    } catch {
      // ignore
    }
  }
  if (sentryClient) {
    try {
      sentryClient.setUser(null);
    } catch {
      // ignore
    }
  }
}

export function captureAppError(error: unknown, context?: EventProps): void {
  if (posthogClient) {
    try {
      posthogClient.captureException(error, context);
    } catch {
      // ignore
    }
  }
  if (sentryClient) {
    try {
      sentryClient.captureException(error, context ? { extra: context } : undefined);
    } catch {
      // ignore
    }
  }
}
