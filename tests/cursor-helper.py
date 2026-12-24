"""Native helper integration checks. Build the app first. No access prompts."""
from pathlib import Path
import os
import subprocess
import sys
import tempfile
import time

helper = Path(__file__).resolve().parent.parent / 'Notch Hider.app/Contents/Helpers/Notch Hider Cursor Guard.app/Contents/MacOS/CursorGuard'
assert helper.is_file(), 'Build the app with ./build.sh first'

def wait_for(predicate, description):
    end = time.monotonic() + 5
    while time.monotonic() < end:
        if predicate():
            return
        time.sleep(0.05)
    raise AssertionError('Timed out: ' + description)

with tempfile.TemporaryDirectory(prefix='notch-cursor-test-') as temp:
    root = Path(temp)
    status, command = root / 'status', root / 'command'
    command.write_text('off')
    process = subprocess.Popen([str(helper), str(status), str(command), str(os.getpid())], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    def state():
        return status.read_text() if status.exists() else ''
    try:
        wait_for(lambda: state() == 'off', 'helper off at startup')
        command.write_text('on')
        wait_for(lambda: state() in ('active', 'permission-needed', 'no-notch'), 'on/access state')
        print('On state:', state())
        command.write_text('off')
        wait_for(lambda: state() == 'off', 'helper releases the event tap')
    finally:
        process.terminate()
        process.wait(timeout=5)
    status.unlink(missing_ok=True)
    command.write_text('off')
    driver = """
import os, subprocess, sys, time
subprocess.Popen([sys.argv[1],sys.argv[2],sys.argv[3],str(os.getpid())], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
"""
    subprocess.run([sys.executable, '-c', driver, str(helper), str(status), str(command)], check=True, timeout=5)
    wait_for(lambda: not command.exists() and not status.exists(), 'parent exit cleanup')

assert subprocess.run([str(helper)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 2
print('PASS: helper startup, off/on, access state, invalid arguments, and parent-exit cleanup')
