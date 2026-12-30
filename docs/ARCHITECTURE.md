# Architecture and database

## System architecture and request flow

The sGIS Active and Priority pages use a different PostgreSQL model from the original ActiveJobsTracker repository. The diagram describes the application flow, not a verified server inventory. Confirm the URL, service, proxy target, port, database and credentials for the actual environment before deployment.

```mermaid
%%{init: {'theme': 'base', 'flowchart': {'nodeSpacing': 20, 'rankSpacing': 45, 'padding': 10, 'htmlLabels': false}, 'themeVariables': {'fontFamily': 'Arial, sans-serif', 'fontSize': '13px', 'background': '#1f1f1f', 'primaryColor': '#2d2e30', 'primaryTextColor': '#e3e3e3', 'clusterBkg': '#2d2e30', 'clusterBorder': '#8e918f', 'lineColor': '#64748b', 'edgeLabelBackground': '#1f1f1f'}, 'themeCSS': '& { background-color: #1f1f1f; } .cluster-label text { fill: #e3e3e3; }'}}%%
flowchart TB
    classDef client fill:#0f172a,stroke:#38bdf8,stroke-width:2px,color:#f8fafc
    classDef iis fill:#1e3a8a,stroke:#60a5fa,stroke-width:2px,color:#ffffff
    classDef appSvc fill:#064e3b,stroke:#34d399,stroke-width:2px,color:#ffffff
    classDef config fill:#334155,stroke:#94a3b8,stroke-width:1.5px,stroke-dasharray:4 4,color:#f8fafc
    classDef dbView fill:#311042,stroke:#c084fc,stroke-width:2px,color:#ffffff
    classDef dbTable fill:#1e293b,stroke:#94a3b8,stroke-width:1.5px,color:#f8fafc

    Browser["Intranet Browser (HTML/JS)<br/>Active: GET api/jobs and POST update<br/>Priority: POST priority/update, notes, update"]
    subgraph Cfg ["Local App Config"]
        Secrets["Protected Pair (Beside App)<br/>jobs/config.json<br/>jobs/secret.key<br/>PRD/DEV badge inferred from DB name"]
    end
    subgraph IIS ["IIS Reverse Proxy"]
        SubApp["Configured IIS Sub-App<br/>URL Rewrite, ARR and IP restrictions<br/>Relative sub-app routing"]
    end
    subgraph App ["Python Service"]
        Waitress["Waitress + Flask Service<br/>Default: 127.0.0.1:5000 (when run directly)<br/>Verify deployed port and interpreter"]
    end
    subgraph DB ["PostgreSQL (sGIS Model)"]
        BaseTables[("job_status and jobs (Tables)<br/>Workflow/priority, notes/due date")]
        ContactsTbl[("contacts (Lookup)<br/>Folder name")]
        TrackerView[("v_brs_jobs_tracker (View)<br/>Active job details (read)")]
    end

    Browser ==>|"Relative paths"| SubApp ==>|"ARR proxy"| Waitress ==>|"psycopg2 pool"| TrackerView
    Waitress ==>|"psycopg2 pool"| BaseTables
    Waitress -.->|"jobs.folder_contact_id lookup"| ContactsTbl
    Secrets -.->|"Startup"| Waitress
    Browser ~~~ Secrets
    Secrets ~~~ SubApp
    ContactsTbl ~~~ TrackerView

    class Browser client
    class SubApp iis
    class Waitress appSvc
    class Secrets config
    class TrackerView dbView
    class BaseTables,ContactsTbl dbTable
```

### How the layers fit together

- **Browser:** Active loads and refreshes jobs via `api/jobs` and sends workflow, highlight and date saves to `update`. Priority uses `priority/update` and `notes`, plus `update` for deadlines. These paths are relative to the configured IIS application.
- **IIS and service:** URL Rewrite and ARR can proxy the sGIS application to Waitress. The script starts at `127.0.0.1:5000` when run directly; do not assume that is the deployed service port. Confirm IIS restrictions, service, interpreter and proxy configuration on the target server.
- **Configuration:** The service reads `jobs\config.json` and `jobs\secret.key` beside the application. Preserve the matching pair and protect access. The PRD/DEV badge is inferred from the database name, not an independent environment check.
- **Data:** `v_brs_jobs_tracker` provides active job details; `job_status` holds workflow, dates and priority; `jobs` holds notes and the fallback due date; `contacts` supplies the folder name. The application uses a `psycopg2` connection pool.

See the [database guide](DATABASE.md) for field relationships and [deployment guide](DEPLOYMENT.md) for operational checks.
