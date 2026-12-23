import { defineMiddleware } from 'hono/handler';
import { secureHeaders } from 'hono/secure-headers';

import type { AppEnv } from '../types';

/**
 * Strict Content-Security-Policy compatible with the Vite production build
 * (hashed external JS/CSS bundles, no inline scripts or styles, no eval).
 *
 * IMPORTANT: `public/_headers` applies the same policy to the static SPA served
 * by Workers Static Assets. A test guards both definitions against drift.
 */
export const CSP_DIRECTIVES = {
  defaultSrc: ["'self'"],
  scriptSrc: ["'self'"],
  styleSrc: ["'self'"],
  imgSrc: ["'self'", 'data:'],
  fontSrc: ["'self'"],
  connectSrc: ["'self'"],
  objectSrc: ["'none'"],
  baseUri: ["'self'"],
  formAction: ["'self'"],
  frameAncestors: ["'none'"],
  upgradeInsecureRequests: [],
};

const hstsValue = 'max-age=63072000; includeSubDomains; preload';

const baseSecureHeaders = secureHeaders({
  contentSecurityPolicy: CSP_DIRECTIVES,
  strictTransportSecurity: hstsValue,
  xFrameOptions: 'DENY',
  xContentTypeOptions: 'nosniff',
  referrerPolicy: 'strict-origin-when-cross-origin',
  crossOriginOpenerPolicy: 'same-origin',
  crossOriginResourcePolicy: 'same-origin',
  permissionsPolicy: {
    camera: [],
    microphone: [],
    geolocation: [],
    payment: [],
  },
  removePoweredBy: true,
});

/** Global security headers + `Cache-Control: no-store` for API responses. */
export const securityHeaders = () =>
  defineMiddleware<AppEnv>(async (c, next) => {
    await baseSecureHeaders(c, async () => {
      await next();
      c.res.headers.set('Cache-Control', 'no-store');
    });
  });
