# BRS Jobs Workflow Web Application - sGIS

Version **2.7.4**

This repository provides the Active Jobs and Priority pages using the sGIS PostgreSQL data model. It is separate from the original ActiveJobsTracker repository and its `brs_jobs` backend. Confirm the sGIS service URL, database and environment with the administrator before making changes; the sGIS URL has not been verified here.

## Screenshots and common tasks

These images use fictional demonstration data and show the shared page layout, not a live sGIS deployment. Badge, version and data may differ.

### Active Jobs

Search, filter deadlines, edit workflow and dates, or export visible rows. Click a workflow cell around its checkbox to save its status highlight.

![Active Jobs tracker showing sample jobs, deadline filters and workflow cells](docs/images/active.png)

### Priority Jobs

Choose a priority, edit a deadline, view notes, and filter by invoicing highlight.

![Priority Jobs table with sample priorities, statuses, notes and deadlines](docs/images/priority.png)

For detailed instructions and more screenshots, see the [user guide](docs/USER-GUIDE.md).

## Documentation

- [User guide](docs/USER-GUIDE.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Database setup and verification](docs/DATABASE.md)
- [Updates and changelog](docs/CHANGELOG.md)
- [Automated tests](docs/TESTING.md)
- [Prepare a release](docs/RELEASE.md)
- [Deploy and roll back](docs/DEPLOYMENT.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md)
