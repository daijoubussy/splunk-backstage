# Stage 1: Build the Backstage application
FROM node:18-bookworm-slim AS builder

WORKDIR /app

# Install build dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    python3-pip \
    python3-venv \
    build-essential \
    git \
    && rm -rf /var/lib/apt/lists/*

# Copy package files first for better caching
COPY package.json package-lock.json ./
COPY plugins/splunk-addon-dev-common/package.json ./plugins/splunk-addon-dev-common/
COPY plugins/splunk-addon-dev-backend/package.json ./plugins/splunk-addon-dev-backend/
COPY plugins/splunk-addon-dev/package.json ./plugins/splunk-addon-dev/
COPY packages/backend/package.json ./packages/backend/

# Install dependencies
RUN npm ci --legacy-peer-deps

# Copy source code
COPY tsconfig.json ./
COPY plugins/ ./plugins/
COPY packages/ ./packages/
COPY scripts/ ./scripts/

# Build all packages
RUN npm run build

# Stage 2: Production image
FROM node:18-bookworm-slim AS runner

WORKDIR /app

# Install runtime dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    python3-pip \
    python3-venv \
    git \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Install UCC framework
RUN pip3 install --break-system-packages splunk-add-on-ucc-framework>=5.35.0

# Create non-root user
RUN useradd -m -u 1000 backstage
RUN mkdir -p /var/splunk-addon-dev/workspace && chown -R backstage:backstage /var/splunk-addon-dev

# Copy built application from builder
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/plugins ./plugins
COPY --from=builder /app/packages ./packages
COPY --from=builder /app/package.json ./
COPY --from=builder /app/scripts ./scripts

# Copy configuration files
COPY app-config.yaml app-config.production.yaml ./

# Set ownership
RUN chown -R backstage:backstage /app

USER backstage

# Environment variables
ENV NODE_ENV=production
ENV LOG_LEVEL=info
ENV WORKSPACE_PATH=/var/splunk-addon-dev/workspace

# Expose ports
EXPOSE 7007

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD curl -f http://localhost:7007/api/splunk-addon-dev/health || exit 1

# Start the backend
CMD ["node", "packages/backend/dist/index.js"]
