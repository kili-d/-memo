#!/bin/bash
set -e

APP_DIR="$(cd "$(dirname "$0")" && pwd)"
VENV="$APP_DIR/.venv"

# 1. Check Python3
if ! command -v python3 &>/dev/null; then
  echo "Error: python3 not found. Install from https://python.org"
  exit 1
fi

# 2. Create venv if not exists
if [ ! -d "$VENV" ]; then
  echo "Setting up Memo environment..."
  python3 -m venv "$VENV"
fi

# 3. Install/upgrade dependencies
"$VENV/bin/pip" install -q --upgrade pip
"$VENV/bin/pip" install -q -r "$APP_DIR/requirements.txt"

# 4. Open browser (small delay for server start)
sleep 1.5 && open "http://localhost:8000" &

# 5. Start server
"$VENV/bin/uvicorn" app:app --host 127.0.0.1 --port 8000 --reload --app-dir "$APP_DIR"
