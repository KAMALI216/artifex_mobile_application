/**
 * Deep Linking and Push Notification Router Service for Artifex Mobile.
 * Handles incoming push notification routing and deep link URLs:
 * - artifex://rfq/{id}
 * - artifex://orders/{id}
 * - artifex://chat/{id}
 * - artifex://reviews/{id}
 * - artifex://admin/reports
 */

export type DeepLinkRoute =
  | { type: 'rfq'; id: string }
  | { type: 'order'; id: string }
  | { type: 'chat'; id: string }
  | { type: 'review'; id: string }
  | { type: 'admin'; queue: string }
  | { type: 'unknown'; rawUrl: string };

export function parseDeepLink(url: string | null | undefined): DeepLinkRoute {
  if (!url) {
    return { type: 'unknown', rawUrl: '' };
  }

  // Normalize scheme: artifex:// or exp:// or https://artifex.org/
  const clean = url
    .replace(/^artifex:\/\//i, '')
    .replace(/^https?:\/\/[^/]+\//i, '')
    .replace(/^\//, '');

  const parts = clean.split('/').filter(Boolean);
  if (parts.length === 0) {
    return { type: 'unknown', rawUrl: url };
  }

  const [section, identifier] = parts;

  switch (section.toLowerCase()) {
    case 'rfq':
    case 'rfqs':
      return { type: 'rfq', id: identifier || '' };
    case 'order':
    case 'orders':
      return { type: 'order', id: identifier || '' };
    case 'chat':
    case 'messages':
    case 'conversations':
      return { type: 'chat', id: identifier || '' };
    case 'review':
    case 'reviews':
      return { type: 'review', id: identifier || '' };
    case 'admin':
      return { type: 'admin', queue: identifier || 'moderation' };
    default:
      return { type: 'unknown', rawUrl: url };
  }
}

export function buildDeepLink(route: DeepLinkRoute): string {
  switch (route.type) {
    case 'rfq':
      return `artifex://rfq/${route.id}`;
    case 'order':
      return `artifex://orders/${route.id}`;
    case 'chat':
      return `artifex://chat/${route.id}`;
    case 'review':
      return `artifex://reviews/${route.id}`;
    case 'admin':
      return `artifex://admin/${route.queue}`;
    case 'unknown':
      return route.rawUrl;
  }
}

export const deepLinkService = {
  parseDeepLink,
  buildDeepLink,
};
