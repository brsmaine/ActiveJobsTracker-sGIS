# Automated testing

This repository has Python backend tests and JavaScript UI tests. Its tests use mocks and do not require a live database or deployment credentials. The original ActiveJobsTracker repository's GitHub Actions workflow and `scripts\check_release.py` are not currently present here.

From the sGIS worktree, using a Python environment with `requirements.txt` installed and Node.js available:

```powershell
python -B -m unittest discover -s tests -p 'test_*.py'
node tests\test_priority_ui.js
node tests\test_tracker_selection.js
node tests\test_tracker_reliability.js
```

The backend tests cover the sGIS view and table contracts, priority and notes, workflow updates, deadline clearing and rollback. The JavaScript suites exercise selection, sorting, notes, date rollback and refresh behavior. These tests do not establish that the configured server, database privileges or live writes work.

Before deployment, follow the [database checks](DATABASE.md). Test saves only on an agreed non-production job, verify the stored values and restore the original values afterward.
