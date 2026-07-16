#!/bin/bash

# Stop script for TCO to Byteplus application
# Usage: ./stop.sh

cd "$(dirname "$0")"

PID_FILE=".server.pid"

if [ -f "$PID_FILE" ]; then
  PID=$(cat "$PID_FILE")
  if kill -0 "$PID" 2>/dev/null; then
    echo "Stopping server (PID: $PID)..."
    kill "$PID" 2>/dev/null
    sleep 2
    # Force kill if still running
    if kill -0 "$PID" 2>/dev/null; then
      echo "Force killing..."
      kill -9 "$PID" 2>/dev/null || true
    fi
    echo "Server stopped."
  else
    echo "Server is not running (stale PID file)."
  fi
  rm -f "$PID_FILE"
else
  echo "No PID file found. Trying to kill by port 3000..."
  PID=$(lsof -ti:3000 2>/dev/null || true)
  if [ -n "$PID" ]; then
    echo "Found process on port 3000 (PID: $PID), stopping..."
    kill "$PID" 2>/dev/null || true
    sleep 1
    kill -9 "$PID" 2>/dev/null || true
    echo "Server stopped."
  else
    echo "No server running."
  fi
fi
