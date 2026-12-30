# Troubleshooting

Record the affected sGIS URL, time and sanitized error. Confirm the intended service and database independently of the inferred PRD/DEV badge. Do not share passwords, keys, configuration contents, job notes or other sensitive data. Avoid write tests outside an approved non-production job.

## Stale page, missing controls or unexpected filtering

1. Clear the Active search and deadline filters; on Priority, cycle the invoicing button until the heading says **All Active**. The invoicing filter follows the saved highlight, not the checkbox.
2. Copy any unsaved note text and hard-refresh with **Ctrl+F5**. Check browser Network and Console panels for failed `static\app.js`, `static\priority.js`, `static\deadline.js` or CSS requests.
3. Compare the deployed template and static files against the intended sGIS release. Deploy the complete matching file set, preserving credentials and IIS configuration; see [deployment](DEPLOYMENT.md).

## Save or refresh fails

- Read the on-screen error, confirm connectivity and verify the stored value after refresh before retrying. A network error can occur after a save succeeds.
- Priority and notes saves reject conflicting changes. Copy unsaved note text, reload and review the current value before retrying.
- Check the browser request (`update`, `priority/update`, `notes` or `api/jobs`) and service logs without collecting sensitive request bodies. Check the [database guide](DATABASE.md) for missing objects or permissions.
- Clearing a deadline updates both `job_status.is_there_a_deadline` and `jobs.date_due`; the transaction fails if the relevant job or status row is missing. Escalate persistent errors rather than repeatedly changing data.

## Site unavailable or service will not start

1. Identify the correct IIS application, proxy, NSSM service, listener, interpreter and startup directory. Check the service's sanitized logs; do not restart an unrelated service.
2. Compare the configured loopback listener with the administrator-provided IIS URL. A working loopback page but failing IIS URL points toward the proxy or access restrictions.
3. Startup requires a matching `config.json` and `secret.key`, the adjacent `VERSION` file, Python dependencies and database connectivity. Do not regenerate or overwrite the existing configuration or key as a diagnostic step.
4. Verify the database host, role, schema and permissions with the DBA. A successful TCP connection alone does not establish authentication or SQL access.

## Recovery

Follow the [rollback procedure](DEPLOYMENT.md): restore the complete previous application and dependency environment, keeping its matching configuration and IIS settings. Database changes require a separate DBA-approved plan.
