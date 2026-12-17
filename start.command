#!/bin/bash
cd "$(dirname "$0")"

echo ""
echo "  ====================================================="
echo "    Starting PinkBloom Planner & Habit Studio..."
echo "  ====================================================="
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "  [ERROR] Node.js was not found on your Mac!"
  echo "  Please install it from https://nodejs.org/ and try again."
  echo ""
  read -p "  Press Enter to close..."
  exit 1
fi

# Check if already running on port 3456
if curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3456/api/health 2>/dev/null | grep -q "200"; then
  echo "  PinkBloom is already running! Opening your browser..."
  open "http://localhost:3456"
  sleep 1
  exit 0
fi

# Open browser shortly after server starts
(sleep 1 && open "http://localhost:3456") &

node server.js
