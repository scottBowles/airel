#!/usr/bin/env python
"""Django's command-line utility for administrative tasks."""
import os
import subprocess
import sys
from pathlib import Path


def ensure_cloud_services():
    """Start Postgres and Redis in a Claude Code cloud session if a resume stopped them.

    bin/cloud-session-start.sh is a near-instant no-op when they already run. Its status
    line goes to stderr, out of the test output.
    """
    if os.environ.get('CLAUDE_CODE_REMOTE') == 'true':
        script = Path(__file__).resolve().parent.parent / 'bin' / 'cloud-session-start.sh'
        subprocess.run(['bash', str(script)], stdout=sys.stderr, check=False)


def main():
    """Run administrative tasks."""
    # Only for test: the script itself runs manage.py migrate and seed_dev while holding its lock.
    if sys.argv[1:2] == ['test']:
        ensure_cloud_services()
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'website.settings')
    try:
        from django.core.management import execute_from_command_line
    except ImportError as exc:
        raise ImportError(
            "Couldn't import Django. Are you sure it's installed and "
            "available on your PYTHONPATH environment variable? Did you "
            "forget to activate a virtual environment?"
        ) from exc
    execute_from_command_line(sys.argv)


if __name__ == '__main__':
    main()
