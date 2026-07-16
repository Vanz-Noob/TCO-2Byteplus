#!/bin/bash

# Start script for TCO to Byteplus application
# Usage: ./start.sh [dev|prod] [port]
# Default: production mode on port 3000

set -e

cd "$(dirname "$0")"

MODE="${1:-prod}"
PORT="${2:-3000}"
PID_FILE=".server.pid"

# Check if .env.local exists, copy from .env.example
if [ ! -f .env.local ] && [ -f .env.example ]; then
  echo "Copying .env.example to .env.local..."
  cp .env.example .env.local
  echo "Please edit .env.local with your API keys."
fi

# Stop existing server if running
if [ -f "$PID_FILE" ]; then
  OLD_PID=$(cat "$PID_FILE")
  if kill -0 "$OLD_PID" 2>/dev/null; then
    echo "Stopping existing server (PID: $OLD_PID)..."
    kill "$OLD_PID" 2>/dev/null || true
    sleep 2
    kill -9 "$OLD_PID" 2>/dev/null || true
  fi
  rm -f "$PID_FILE"
fi

if [ "$MODE" = "dev" ]; then
  echo "Starting development server on port $PORT..."
  nohup npm run dev -- -p "$PORT" > .server.log 2>&1 &
  echo $! > "$PID_FILE"
  echo "Dev server started (PID: $(cat $PID_FILE))"
  echo "Log: tail -f .server.log"
else
  # Build if .next doesn't exist or is stale
  if [ ! -d .next ] || [ ! -f .next/BUILD_ID ]; then
    echo "Building application..."
    npm run build
  fi

  echo "Starting production server on port $PORT..."
  nohup npm start -- -p "$PORT" > .server.log 2>&1 &
  echo $! > "$PID_FILE"
  echo "Production server started (PID: $(cat $PID_FILE))"
fi

echo "URL: http://localhost:$PORT"
echo "Log: tail -f .server.log"
echo "Stop: ./stop.sh"
