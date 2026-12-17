#!/bin/zsh
# Toggle: run once to hide the notch, run again to show it.
DIR="${0:A:h}"
PIDFILE="$DIR/.notch.pid"
if [[ -f "$PIDFILE" ]] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
  kill "$(cat "$PIDFILE")" && rm -f "$PIDFILE"
  echo "Notch bar removed."
else
  nohup osascript -l JavaScript "$DIR/notch.js" >/dev/null 2>&1 &
  echo $! > "$PIDFILE"
  echo "Notch hidden (run again to undo)."
fi
