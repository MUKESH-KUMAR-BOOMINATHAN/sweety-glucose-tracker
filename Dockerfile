# syntax=docker/dockerfile:1
#
# Builds ONE image that contains the API and the built React app, so the whole project runs
# from a single container (plus the database).

# ---------- Stage 1: build the React app ----------
FROM node:24-slim AS client-build
WORKDIR /client

# Copy only the package files first. Docker caches each step, so the (slow) npm install is
# repeated only when the dependencies change, not on every code edit.
COPY client/package.json client/package-lock.json ./
RUN npm ci

COPY client/ ./
RUN npm run build            # -> /client/dist

# ---------- Stage 2: the API, serving the built app ----------
FROM node:24-slim
ENV NODE_ENV=production
WORKDIR /app

COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev        # production dependencies only: no Jest or test tools

COPY server/ ./
# The server serves this folder when it exists (see staticDir in server/src/config.js).
COPY --from=client-build /client/dist ./public

# Do not run as root inside the container.
RUN chown -R node:node /app
USER node

EXPOSE 4000

# On start: apply any pending migrations, optionally load the demo data, then start the API.
# `exec` makes the server the main process so it receives stop signals properly.
CMD ["sh", "-c", "node src/db/migrate.js && if [ \"$SEED_DEMO_DATA\" = \"true\" ]; then node src/db/seed.js; fi && exec node src/server.js"]
