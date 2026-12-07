#!/bin/sh
# Double-click in Finder: starts server.py on port 8080 and opens the page.
# Close the Terminal window or press Ctrl+C to stop the server.
cd "$(dirname "$0")" || exit 1
(sleep 1 && open "http://localhost:8080") &
python3 server.py
