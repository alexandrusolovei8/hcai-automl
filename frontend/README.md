# Frontend

Angular 21 client of HCAI AutoML: standalone components, signals, no zone.js. The [main README](../README.md) explains
how to run the whole app, and [CLAUDE.md](../CLAUDE.md) describes the architecture and conventions.

```bash
npm ci
npm start                    # http://localhost:4200, expects the API on http://localhost:8000
npm run lint
npx ng test --watch=false    # Vitest
npm run build                # dist/frontend, served by nginx in Docker
```
