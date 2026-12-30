# Database setup and verification

The sGIS application uses existing PostgreSQL objects; it does not create its database or automatically run migrations. Coordinate schema and permission changes with the database administrator (DBA). The original ActiveJobsTracker repository's `brs_jobs` schema and diagrams do not describe this backend.

## Identify the target first

Confirm the service's actual host, database, role, search path, application directory and matching `config.json` / `secret.key` pair. The PRD/DEV badge is inferred from the database name, so verify independently. Never share credentials or configuration contents. The previously inspected sGIS database was `sgis_dev`; this does not establish where a particular deployed service connects.

## Page fields and database relationships

```mermaid
%%{init: {'theme': 'base', 'flowchart': {'nodeSpacing': 20, 'rankSpacing': 45, 'padding': 10, 'htmlLabels': false}, 'themeVariables': {'fontFamily': 'Arial, sans-serif', 'fontSize': '13px', 'background': '#1f1f1f', 'primaryColor': '#2d2e30', 'primaryTextColor': '#e3e3e3', 'clusterBkg': '#2d2e30', 'clusterBorder': '#8e918f', 'lineColor': '#64748b', 'edgeLabelBackground': '#1f1f1f'}, 'themeCSS': '& { background-color: #1f1f1f; } .cluster-label text { fill: #e3e3e3; }'}}%%
flowchart LR
    classDef active fill:#064e3b,stroke:#34d399,stroke-width:2px,color:#ffffff
    classDef priority fill:#1e3a8a,stroke:#60a5fa,stroke-width:2px,color:#ffffff
    classDef table fill:#1e293b,stroke:#94a3b8,stroke-width:1.5px,color:#f8fafc
    classDef lookup fill:#334155,stroke:#fbbf24,stroke-width:1.5px,stroke-dasharray:4 4,color:#f8fafc
    classDef view fill:#311042,stroke:#c084fc,stroke-width:2px,color:#ffffff

    subgraph Views ["Frontend UI Views (active jobs only)"]
        direction TB
        ActiveUI["Active Tracker Page<br/>Workflow checkboxes<br/>Highlight and dates"]
        PriorityUI["Priority Board Page<br/>Priority rank, shared notes and deadline<br/>Invoicing filter uses saved highlight"]
    end
    subgraph WriteLayer ["PostgreSQL Base Tables (transactional saves)"]
        direction TB
        JobStatusTbl[("job_status<br/>job_id identifies the job<br/>Active: workflow, highlight, start date, active<br/>Priority: priority with conflict check<br/>Both: is_there_a_deadline")]
        JobsTbl[("jobs<br/>notes shared with other apps; conflict checked<br/>date_due cleared with status deadline<br/>folder_contact_id identifies folder contact")]
    end
    subgraph ReadLayer ["PostgreSQL Read Objects (joined on sid / job_id)"]
        direction TB
        ContactsTbl[("contacts (Lookup)<br/>contact_name = Folder Name<br/>Joined via jobs.folder_contact_id")]
        TrackerView[("v_brs_jobs_tracker (View)<br/>sid identifies the job<br/>client_name = Primary Contact<br/>Deadline: status deadline, then jobs.date_due<br/>Active status, workflow and highlight")]
    end

    ActiveUI -->|"SELECT active jobs"| TrackerView
    PriorityUI -->|"SELECT active jobs"| TrackerView
    ActiveUI -->|"UPDATE workflow, highlight, dates"| JobStatusTbl
    PriorityUI -->|"UPDATE priority, deadline"| JobStatusTbl
    ActiveUI -->|"Clear date_due"| JobsTbl
    PriorityUI -->|"UPDATE notes; clear date_due"| JobsTbl
    ActiveUI -.->|"Folder contact lookup"| ContactsTbl
    PriorityUI -.->|"Folder contact lookup"| ContactsTbl

    class ActiveUI active
    class PriorityUI priority
    class ContactsTbl lookup
    class TrackerView view
    class JobStatusTbl,JobsTbl table
```

- Both pages show active rows from `v_brs_jobs_tracker`, joined to `job_status` and `jobs` by `sid` / `job_id`. `sid` identifies saves and must identify one job.
- Folder Name is the `contacts.contact_name` selected by `jobs.folder_contact_id`; Primary Contact is the view's `client_name`. Confirm the latter's intended meaning with the environment owner.
- Active saves workflow checkboxes, highlighted status and dates to `job_status`. Priority saves its priority to `job_status` and notes to `jobs.notes`; both pages can edit the deadline. The Priority invoicing filter uses the saved highlight, not the checkbox.
- The view uses `COALESCE(job_status.is_there_a_deadline, jobs.date_due)`. Clearing a deadline clears both values in one transaction. Notes are shared with other applications using `jobs.notes`. Priority and note saves check the original value for conflicts.
- Status updates require exactly one matching `job_status` row. When clearing a deadline, a missing or non-unique job also rolls back the transaction. Timestamp maintenance remains the database's responsibility.

The application role needs schema access, SELECT on the view, `job_status`, `jobs`, and `contacts`, plus UPDATE on editable `job_status` columns and `jobs.notes` / `jobs.date_due`. The view's dependencies and security configuration can affect required permissions; coordinate least-privilege grants with the DBA.

## Read-only checks

Connect as the intended application role, using the service's database and search path. The following does not modify data:

```sql
SELECT current_database(), current_user, current_setting('search_path'),
	   to_regclass('v_brs_jobs_tracker') AS tracker,
	   to_regclass('job_status') AS job_status,
	   to_regclass('jobs') AS jobs,
	   to_regclass('contacts') AS contacts;

SELECT table_name, column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('v_brs_jobs_tracker', 'job_status', 'jobs', 'contacts')
ORDER BY table_name, ordinal_position;
```

A missing object or field requires investigation; `information_schema` only exposes columns visible to the connected role, and the objects may resolve outside `public`. Ask the DBA to verify uniqueness of `job_id`, view dependencies, permissions and constraints. A schema inspection does not prove writes will succeed.

## Schema changes and verification

1. Confirm the target and approved change, take a current backup and confirm a tested restore and rollback plan.
2. Compare the schema and permissions with the requirements. The historical `jobs\migrations\add_job_priority.sql` is not run automatically; verify whether the column exists and review any migration with the DBA before applying it.
3. Test an approved change on a representative non-production database first. After applying it, rerun read-only checks and restart the correct service if needed.
4. On an agreed test job, verify both pages, workflow and highlight, priority, notes and saving/clearing a deadline; restore the original values afterward. Database rollback is separate from application-file rollback.

See [deployment](DEPLOYMENT.md) and [troubleshooting](TROUBLESHOOTING.md).
