# Use official Node.js LTS image based on Debian
FROM node:20-slim

# Install system dependencies: ffmpeg, python3 (needed by yt-dlp), curl
RUN apt-get update && apt-get install -y \
    ffmpeg \
    python3 \
    curl \
    wget \
    ca-certificates \
    --no-install-recommends && rm -rf /var/lib/apt/lists/*

# Install yt-dlp binary
RUN curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp \
    && chmod a+rx /usr/local/bin/yt-dlp

# Set working directory
WORKDIR /app

# Copy and install backend dependencies
COPY backend/package*.json ./backend/
RUN cd backend && npm install --omit=dev

# Copy and build frontend
COPY frontend/package*.json ./frontend/
RUN cd frontend && npm install

COPY frontend/ ./frontend/
RUN cd frontend && npm run build

# Copy backend source (after frontend build so cache layers are efficient)
COPY backend/ ./backend/

# Copy built frontend into backend's public folder for serving
RUN cp -r frontend/dist ./backend/public

# Expose port
EXPOSE 3001

# Start the backend server
CMD ["node", "backend/server.js"]
