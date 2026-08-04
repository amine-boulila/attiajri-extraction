# =============================================================================
# STAGE 1 — deps
# Purpose: install node_modules in isolation so the runtime stage stays clean.
# We separate this into its own stage so Docker can cache the npm install layer.
# If only source code changes (but not package.json), Docker reuses this layer.
# =============================================================================
FROM node:22-slim AS deps

# WORKDIR creates /app and sets it as the default directory for all
# subsequent RUN, COPY, and CMD instructions.
WORKDIR /app

# Copy ONLY the package manifests first.
# Docker builds images layer by layer. By copying package.json and
# package-lock.json before the source code, Docker can cache the
# npm ci layer. It only re-runs npm ci when these files change.
COPY package.json package-lock.json ./

# npm ci is the CI-safe version of npm install:
#   - Reads exact versions from package-lock.json (reproducible builds)
#   - Deletes node_modules before installing (clean slate)
#   - Fails if package-lock.json is out of sync with package.json
RUN npm ci


# =============================================================================
# STAGE 2 — development runtime
# Purpose: the actual running container for local development.
# Source code is NOT copied here — it is bind-mounted by docker-compose,
# so every file change on your host is immediately reflected in the container.
# =============================================================================
FROM node:22-slim AS development

# Tell Node.js / Express we are in development mode.
# server.ts checks this to enable Vite middleware instead of serving the dist.
ENV NODE_ENV=development

WORKDIR /app

# Copy node_modules from the deps stage.
# We do NOT copy source code here — docker-compose will bind-mount it.
# This means:
#   - node_modules lives inside the image (fast, no host/container mismatch)
#   - source files come from your host (hot reload works instantly)
COPY --from=deps /app/node_modules ./node_modules

# Inform Docker (and humans) that this container listens on port 3000.
# This does NOT publish the port — that is done in docker-compose.
EXPOSE 3000

# tsx is a TypeScript runner (like ts-node but faster).
# server.ts starts Express on port 3000 and loads Vite as middleware,
# giving you HMR (Hot Module Replacement) without a separate build step.
CMD ["node_modules/.bin/tsx", "server.ts"]
