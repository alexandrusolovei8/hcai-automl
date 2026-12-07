/**
 * Production build: the API is served from the same origin under /api (a reverse
 * proxy in front of the backend, see docker-compose), so no CORS is needed.
 */
export const environment = {
  apiUrl: '/api',
};
