# User guide

The sGIS tracker shows active jobs and their workflow, priorities, notes and deadlines. Confirm the correct sGIS URL and database with the administrator before editing. The PRD/DEV badge is inferred from the database name; it is not an independent environment check.

The screenshots use fictional demonstration data from the shared page layout, not a live sGIS deployment. Database name, badge, version and contents may differ.

## Open and navigate

Open the administrator-provided sGIS URL. Use **Priority** or **Back to Active Jobs** to switch pages. Click a job number to select the corresponding row on the other page. Clicking a row or focusing a control highlights it separately from the saved workflow highlight.

Both pages initially sort by priority, with levels 1–20 first, other existing values next, and unassigned jobs last. Click headings to sort and click again to reverse. Hover over Active headings for descriptions.

## Active Jobs

![Active Jobs tracker showing sample jobs, deadline filters and workflow cells](images/active.png)

The table scrolls horizontally to reveal workflow columns. Folder Name comes from the job's folder contact; Primary Contact uses the existing tracker view's client name.

### Find and view jobs

- Search by job number, contact, revision, folder, address or town. Clear the search with the adjacent button.
- **Deadlines Only** and **Overdue Only** can be combined with search. Click a filter again to turn it off.
- **Refresh** loads changes; the page also checks automatically. A failed refresh is shown in the sync indicator. **Export CSV** downloads visible rows.

### Update workflow and dates

- Click a checkbox to change it. Click its surrounding cell to save a workflow highlight; click it again to clear it. The highlight is the Priority page's Status and is separate from the checkbox value.
- Edit **Start Date** or **Deadline** directly. A deadline is red when overdue, amber through 14 days away, and green when more than 14 days away. Clearing a deadline also clears the fallback due date in sGIS.
- Uncheck **Active** and confirm to remove a job from the active list. Use **Undo** on the dimmed row before refreshing or leaving to restore it.
- Watch for save errors. If a date save fails, its previous displayed value is restored. A network error can occur after a save, so refresh and verify before retrying.

## Priority Jobs

![Priority Jobs table with sample priorities, statuses, notes and deadlines](images/priority.png)

### Invoicing views

The button names the next action; the heading describes the current view.

| Current view | Button | Next view |
|---|---|---|
| All active jobs | Hide Invoicing | Excludes invoicing-highlighted jobs |
| No invoicing | Invoicing ONLY | Shows only invoicing-highlighted jobs |
| Invoicing only | Show All | Shows all active jobs |

The filter follows the saved **Invoicing cell highlight**, not the checkbox.

![Priority Jobs filtered to invoicing-highlighted sample jobs](images/invoicing.png)

### Priority, deadlines and notes

- Choose **N/A** or a priority from 1 to 20; 1 is highest. Changes save immediately; existing values are not renumbered.
- Edit or clear **Deadline**. If saving fails, the previous displayed date is restored.
- Select **Notes**, enter a new note and select **Save**. New notes appear above previous notes with a timestamp in the application server's local time zone. Notes are shared through `jobs.notes`.
- The Notes button indicates the age of the newest recognizable timestamp. Hover for its description; unknown or future timestamps have an unknown age.
- Click **Notes** to sort by note timestamp; Deadline sorting is chronological and Status sorting uses the visible label.

![Notes dialog with a fictional previous note and a new note ready to save](images/notes.png)

### Save errors and conflicts

Wait for **Saved** before moving on. If an error appears, verify the stored value before retrying. Priority and notes saves detect concurrent changes; reload and review the current value before saving again. Copy any unsaved note text before reloading.
