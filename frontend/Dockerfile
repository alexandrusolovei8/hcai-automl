# Frontend: Angular production build served by nginx, which also proxies /api to
# the backend (same origin, so no CORS and the session cookie just works).
FROM node:22-alpine AS build
WORKDIR /app
# Same npm as package.json "packageManager".
RUN npm install -g npm@11.6.2
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npx ng build --configuration production

FROM nginx:1.28-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/frontend/browser /usr/share/nginx/html
EXPOSE 80
