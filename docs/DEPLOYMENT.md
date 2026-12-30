# Deployment and rollback

Use files from a verified commit in this repository, not a package from the original ActiveJobsTracker repository. The actual sGIS URL, service, physical directory and database have not been independently established by this guide. Identify them with the server administrator before acting.

## Deploy to the existing server

1. Confirm the target database, IIS application and proxy target, NSSM service, listener, application directory and Python interpreter. Verify the actual database independently of the page badge.
2. Prepare and verify an allowlisted staging directory as described in [release preparation](RELEASE.md). This branch does not generate a package or manifest automatically.
3. Stop only the identified sGIS service. Back up its complete application directory and dependency environment to an access-controlled location. Backups can contain credentials. Preserve its matching `config.json` / `secret.key` and its existing IIS `web.config`.
4. If dependencies must change, use the service's actual interpreter and `requirements.txt`, preferably in a dedicated environment. Confirm compatibility with the pinned versions before changing the service interpreter; retain the old environment for rollback.
5. Copy `WebTableViewer.py`, `VERSION`, the complete `templates` and `static` directories, and `requirements.txt` from staging into the target application directory. Do not copy credentials or overwrite the server's `web.config`. Restart the identified service; `VERSION` is read at startup. No database migration runs automatically.

## Verify and roll back

- Check the configured loopback listener and the administrator-provided IIS URL, then open both Active and Priority pages. Confirm the intended database, badge and version. Hard-refresh to avoid cached scripts.
- In a non-production environment, use an agreed test job to verify workflow, highlight, priority, notes and deadline saves, including clearing a deadline. Verify persisted values after refresh and restore the original values; clearing a deadline also clears `jobs.date_due`.
- Check service logs and static file requests for errors. Confirm compression and access restrictions remain as intended; do not modify IIS settings simply to test a release.
- If verification fails, stop the target service, restore its complete previous application and dependency environment, retain the matching credentials and IIS settings, then restart and verify. Database changes require a separate DBA-approved rollback plan.

See [troubleshooting](TROUBLESHOOTING.md) and [database setup](DATABASE.md).
