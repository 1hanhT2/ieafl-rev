/**
 * Optional, privacy-safe product analytics, session replay, error tracking (PostHog)
 * and optional Sentry error monitoring.
 *
 * SDKs are lazy-loaded only when their environment keys are configured.
 */

type EventProps = Record<string, string | number | boolean | null | undefined>;

export interface FeedbackSurveyResult {
  opened: boolean;
  reason?: 'unconfigured' | 'no_survey' | 'error';
  surveyId?: string;
}

declare global {
  interface Window {
    IEAFL_TELEMETRY?: {
      trackEvent: (name: string, properties?: EventProps) => void;
      captureAppError: (error: unknown, context?: EventProps) => void;
      openFeedbackSurvey: (source?: string) => Promise<FeedbackSurveyResult>;
    };
  }
}

const POSTHOG_KEY = String(import.meta.env.VITE_POSTHOG_KEY ?? '').trim();
const POSTHOG_HOST =
  String(import.meta.env.VITE_POSTHOG_HOST ?? 'https://us.i.posthog.com').trim() ||
  'https://us.i.posthog.com';
const POSTHOG_FEEDBACK_SURVEY_ID = String(
  import.meta.env.VITE_POSTHOG_FEEDBACK_SURVEY_ID ?? ''
).trim();
const SENTRY_DSN = String(import.meta.env.VITE_SENTRY_DSN ?? '').trim();

let posthogClient: typeof import('posthog-js').default | null = null;
let posthogReadyPromise: Promise<typeof import('posthog-js').default | null> | null = null;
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

  window.IEAFL_TELEMETRY = { trackEvent, captureAppError, openFeedbackSurvey };

  if (!POSTHOG_KEY) {
    if (import.meta.env.DEV) {
      console.error(
        'VITE_POSTHOG_KEY variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once VITE_POSTHOG_KEY is configured'
      );
    }
  } else {
    const isCustomDomain =
      window.location.hostname === 'ieafl.shop' ||
      window.location.hostname === 'www.ieafl.shop';
    posthogReadyPromise = import('posthog-js')
      .then(({ default: posthog }) => {
        posthog.init(POSTHOG_KEY, {
          api_host: isCustomDomain ? '/ingest' : POSTHOG_HOST,
          ui_host: 'https://us.posthog.com',
          person_profiles: 'identified_only',
          respect_dnt: true,
          autocapture: true,
          capture_pageview: true,
          capture_pageleave: true,
          capture_exceptions: true,
          disable_surveys: false,
          disable_session_recording: false,
          session_recording: {
            // Privacy-first defaults for student-facing screens
            maskAllInputs: true,
            maskTextSelector: '*',
          },
        });
        posthogClient = posthog;
        return posthog;
      })
      .catch(() => {
        // Never disrupt the app if analytics fails to load
        return null;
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

export async function openFeedbackSurvey(source = 'unknown'): Promise<FeedbackSurveyResult> {
  if (!POSTHOG_KEY) {
    return { opened: false, reason: 'unconfigured' };
  }
  const posthog =
    posthogClient || (posthogReadyPromise ? await posthogReadyPromise : null);
  if (!posthog) {
    return { opened: false, reason: 'error' };
  }

  const route = typeof window !== 'undefined' ? window.location.hash || '#/' : '#/';

  try {
    let surveyId = POSTHOG_FEEDBACK_SURVEY_ID;
    if (!surveyId) {
      surveyId = await new Promise<string>((resolve) => {
        const timer = window.setTimeout(() => resolve(''), 4000);
        try {
          posthog.getSurveys((surveys) => {
            window.clearTimeout(timer);
            const active = (surveys || []).filter(
              (s) => Boolean(s.start_date) && !s.end_date
            );
            const popoverOrWidget = active.filter(
              (s) => s.type === 'popover' || s.type === 'widget'
            );
            const preferred =
              popoverOrWidget.find((s) => /feedback|bug|report/i.test(s.name || '')) ||
              popoverOrWidget[0] ||
              active.find((s) => /feedback|bug|report/i.test(s.name || '')) ||
              active[0];
            resolve(preferred?.id || '');
          }, true);
        } catch {
          window.clearTimeout(timer);
          resolve('');
        }
      });
    }

    if (!surveyId) {
      trackEvent('feedback_button_clicked', { source, route, has_survey: false });
      return { opened: false, reason: 'no_survey' };
    }

    trackEvent('feedback_button_clicked', {
      source,
      route,
      has_survey: true,
      survey_id: surveyId,
    });

    posthog.displaySurvey(surveyId, {
      displayType: 'popover',
      ignoreConditions: true,
      ignoreDelay: true,
    });
    return { opened: true, surveyId };
  } catch {
    return { opened: false, reason: 'error' };
  }
}

export function trackEvent(name: string, properties?: EventProps): void {
  if (posthogClient) {
    try {
      posthogClient.capture(name, properties);
    } catch {
      // ignore
    }
    return;
  }
  if (posthogReadyPromise) {
    void posthogReadyPromise.then((ph) => {
      try {
        ph?.capture(name, properties);
      } catch {
        // ignore
      }
    });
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
  } else if (posthogReadyPromise) {
    void posthogReadyPromise.then((ph) => {
      try {
        ph?.captureException(error, context);
      } catch {
        // ignore
      }
    });
  }
  if (sentryClient) {
    try {
      sentryClient.captureException(error, context ? { extra: context } : undefined);
    } catch {
      // ignore
    }
  }
}
