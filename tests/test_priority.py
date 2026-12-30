import importlib.util
import json
from datetime import datetime
from html import unescape
from pathlib import Path
import re
import unittest
from unittest.mock import MagicMock, mock_open, patch

import flask
import psycopg2.pool
import cryptography.fernet
import waitress


MODULE_PATH = Path(__file__).resolve().parents[1] / "jobs" / "WebTableViewer.py"


def load_app():
    pool = MagicMock()
    conn = pool.getconn.return_value
    cursor = conn.cursor.return_value.__enter__.return_value
    cursor.fetchone.return_value = (1,)
    config = {"host": "test", "database": "test", "user": "test", "encrypted_password": "test"}
    spec = importlib.util.spec_from_file_location("web_table_viewer_test", MODULE_PATH)
    module = importlib.util.module_from_spec(spec)
    with patch("os.path.exists", return_value=True), \
         patch("builtins.open", mock_open(read_data=b"key")), \
         patch("json.load", return_value=config), \
         patch("cryptography.fernet.Fernet") as fernet, \
         patch("psycopg2.pool.ThreadedConnectionPool", return_value=pool):
        fernet.return_value.decrypt.return_value = b"password"
        spec.loader.exec_module(module)
    return module, conn, cursor


class PriorityPageTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.module, cls.conn, cls.cursor = load_app()
        cls.client = cls.module.app.test_client()

    def setUp(self):
        self.conn.reset_mock()
        self.cursor.reset_mock()
        self.cursor.rowcount = 1

    def test_priority_rows_and_multiline_notes(self):
        notes = 'First line\n<note> "quoted"'
        self.cursor.fetchall.return_value = [{"sid": 7, "job_no": "123", "priority": 0, "client_name": "Client", "status": "cad", "notes": notes}]
        response = self.client.get("/priority")
        self.assertEqual(response.status_code, 200)
        html = response.get_data(as_text=True)
        self.assertLess(html.index('data-sort-column="0">job_no'), html.index('data-sort-column="1">priority'))
        self.assertLess(html.index('data-sort-column="1">priority'), html.index('data-sort-column="2">Status'))
        self.assertLess(html.index('data-sort-column="2">Status'), html.index('data-sort-column="3">folder_name'))
        self.assertIn('class="sortable sort-asc" scope="col" aria-sort="ascending"', html)
        self.assertIn('data-sort-column="5">Notes', html)
        self.assertIn('<textarea id="notes-text" rows="8" readonly></textarea>', html)
        self.assertIn('<textarea id="new-note" rows="5"></textarea>', html)
        self.assertIn('data-original="0"', html)
        self.assertIn('<option value="0" data-legacy selected>Current: 0</option>', html)
        self.assertIn('<td data-sort-value="cad"><span class="status-badge col-pink">CAD</span></td>', html)
        self.assertEqual(json.loads(unescape(re.search(r'data-notes="([^"]*)"', html).group(1))), notes)
        query = self.cursor.execute.call_args.args[0]
        self.assertIn("FROM v_brs_jobs_tracker AS tracker", query)
        self.assertIn("JOIN job_status AS status ON status.job_id = tracker.sid", query)
        self.assertIn("JOIN jobs AS job ON job.job_id = tracker.sid", query)
        self.assertIn("WHERE tracker.active IS TRUE", query)
        self.assertIn("WHEN status.priority BETWEEN 1 AND 20 THEN 0", query)
        self.assertIn("WHEN status.priority IS NULL THEN 2", query)
        self.assertIn("THEN status.priority END ASC", query)
        for page_query in (query, self.module.SQL_QUERY):
            self.assertIn("folder_contact.contact_id = job.folder_contact_id", page_query)
            self.assertIn("folder_contact.contact_name AS folder_name", page_query)
            self.assertIn("tracker.client_name AS primary_contact", page_query)

    def test_both_pages_display_folder_and_primary_contact(self):
        row = {field: False for field in self.module.BOOLEAN_FIELDS}
        row.update(sid=7, job_no="123", priority=1, folder_name="Folder contact",
                   primary_contact="Client contact", status="cad", notes="",
                   start_date=None, is_there_a_deadline=None, date_file_closed=None,
                   highlighted_col=None)
        self.cursor.fetchall.return_value = [row]
        for path in ("/", "/priority"):
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 200)
                html = response.get_data(as_text=True)
                self.assertIn("Folder contact", html)
                self.assertIn("Client contact", html)

    def test_status_colors_match_tracker_and_empty_status(self):
        colors = {
            "schedule_chris": "col-green", "field_work": "col-green", "chris_2nd_visit": "col-green",
            "res_dept": "col-blue", "res_dept_2": "col-blue",
            "cad": "col-pink", "cad_changes": "col-pink",
            "review_by_nick": "col-orange", "nicholas_review_2": "col-orange",
            "invoicing": "col-yellow",
            "active": "", "drone": "", "wetlands": "", "back_to_cad_or_research": "",
            "prelim_to_client": "", "response_client": "", "remove_prelim": "", "finalize_plan": "",
            "close_case_gis": "", "three_copies": "", "file_w_registry": "", "unknown": ""
        }
        for status, color in colors.items():
            with self.subTest(status=status):
                self.cursor.fetchall.return_value = [{"sid": 7, "job_no": "123", "priority": None, "client_name": "Client", "status": status, "notes": ""}]
                html = self.client.get("/priority").get_data(as_text=True)
                self.assertIn(f'<td data-sort-value="{status}"><span class="status-badge {color}">', html)
        self.cursor.fetchall.return_value = [{"sid": 7, "job_no": "123", "priority": None, "client_name": "Client", "status": None, "notes": ""}]
        html = self.client.get("/priority").get_data(as_text=True)
        self.assertIn('<td data-sort-value="">—</td>', html)

    def test_active_tracker_keeps_shared_workflow_columns(self):
        with self.module.app.test_request_context():
            row = {field: False for field in self.module.BOOLEAN_FIELDS}
            row.update(sid=1, job_no="123", client_name="Client", rev_no=None, owner=None, locus_addr=None, town=None,
                       start_date=None, is_there_a_deadline=None, date_file_closed=None, highlighted_col="cad")
            html = self.module.render_template("index.html", rows=[row], error=None, **self.module.get_env_context())
        self.assertIn('center check-cell col-pink highlighted', html)
        self.assertIn('data-col="cad"', html)
        self.assertIn('center check-cell col-green', html)
        self.assertEqual(html.count('class="center check-cell '), len(self.module.BOOLEAN_FIELDS))

    def test_tracker_and_priority_share_selected_row_style(self):
        css = (MODULE_PATH.parent / "static" / "style.css").read_text(encoding="utf-8")
        self.assertIn('tbody tr.row-selected td {', css)
        self.assertIn('#jobs-table tbody tr.row-selected td.check-cell.highlighted', css)
        self.assertIn('inset 0 0 0 2px var(--highlight-border)', css)

    def test_priority_dropdown_values_and_selection(self):
        for priority in (None, 0, *range(1, 21), 21):
            with self.subTest(priority=priority):
                self.cursor.fetchall.return_value = [{"sid": 8, "job_no": "456", "priority": priority, "client_name": "Client", "status": "cad", "notes": ""}]
                html = self.client.get("/priority").get_data(as_text=True)
                self.assertIn('aria-label="Priority for job 456"', html)
                expected_level = priority if priority in range(1, 21) else ""
                self.assertIn(f'data-level="{expected_level}"', html)
                for level in range(1, 21):
                    self.assertRegex(html, rf'<option value="{level}"\s*{("selected" if level == priority else "")}>{level}</option>')
                self.assertIn('<option value="" selected>N/A</option>' if priority is None else '<option value="" >N/A</option>', html)

    def test_priority_color_ramp_has_twenty_distinct_ordered_hues(self):
        css = (MODULE_PATH.parent / "static" / "style.css").read_text(encoding="utf-8")
        colors = {int(level): int(hue) for level, hue in re.findall(
            r'\.priority-select\[data-level="(\d+)"\]\s*\{\s*--priority-hue:\s*(\d+);', css
        )}
        self.assertEqual(set(colors), set(range(1, 21)))
        hues = [colors[level] for level in range(1, 21)]
        self.assertEqual(hues[0], 0)
        self.assertEqual(hues[-1], 120)
        self.assertTrue(all(left < right for left, right in zip(hues, hues[1:])))

    def test_save_and_clear_priority(self):
        for value, original in ((3, None), (None, 5), (1, 0), (20, 21), (6, 20)):
            with self.subTest(value=value, original=original):
                response = self.client.post("/priority/update", json={"sid": 7, "value": value, "original": original})
                self.assertEqual(response.status_code, 200)
                self.assertEqual(self.cursor.execute.call_args.args[1], (value, 7, original))
                self.assertIn("UPDATE job_status SET priority", self.cursor.execute.call_args.args[0])
                self.assertIn("job_id = %s AND priority IS NOT DISTINCT FROM %s", self.cursor.execute.call_args.args[0])
        self.assertEqual(self.conn.commit.call_count, 5)

    def test_invalid_priority_and_conflicts(self):
        for value in (0, 21, True, "1", [], 1.0):
            with self.subTest(value=value):
                response = self.client.post("/priority/update", json={"sid": 7, "value": value, "original": None})
                self.assertEqual(response.status_code, 400)
        response = self.client.post("/priority/update", json={"sid": 7, "value": 1})
        self.assertEqual(response.status_code, 400)
        self.cursor.execute.assert_not_called()
        self.cursor.rowcount = 0
        response = self.client.post("/priority/update", json={"sid": 7, "value": 2, "original": None})
        self.assertEqual(response.status_code, 409)
        self.conn.rollback.assert_called_once()
        self.conn.commit.assert_not_called()

    def test_existing_tracker_deadline_clear_and_read_only_owner(self):
        response = self.client.post("/update", json={"sid": 7, "field": "is_there_a_deadline", "value": None})
        self.assertEqual(response.status_code, 200)
        statements = [call.args[0] for call in self.cursor.execute.call_args_list]
        self.assertIn("UPDATE job_status SET is_there_a_deadline", statements[0])
        self.assertIn("UPDATE jobs SET date_due = NULL", statements[1])
        response = self.client.post("/update", json={"sid": 7, "field": "owner", "value": "changed"})
        self.assertEqual(response.status_code, 400)
        self.assertIn("FROM v_brs_jobs_tracker", self.module.SQL_QUERY)

    def test_deadline_clear_rolls_back_if_job_is_missing(self):
        self.cursor.execute.side_effect = lambda *args: setattr(self.cursor, 'rowcount', 0) if 'UPDATE jobs' in args[0] else None
        response = self.client.post('/update', json={'sid': 7, 'field': 'is_there_a_deadline', 'value': None})
        self.assertEqual(response.status_code, 404)
        self.conn.rollback.assert_called_once()
        self.conn.commit.assert_not_called()
        self.cursor.execute.side_effect = None

    def test_notes_can_be_cleared(self):
        response = self.client.post('/notes', json={'sid': 7, 'original': 'old', 'existing': '', 'new_note': ''})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()['notes'], '')
        self.assertEqual(self.cursor.execute.call_args.args[1], ('', 7, 'old'))
        self.assertIn('UPDATE jobs SET notes = %s', self.cursor.execute.call_args.args[0])

    def test_new_note_gets_timestamp_and_preserves_existing_text(self):
        with patch.object(self.module, "datetime", wraps=datetime) as clock:
            clock.now.return_value = datetime(2026, 12, 16, 10, 22)
            response = self.client.post("/notes", json={
                "sid": 7, "original": "Old note", "existing": "Old note",
                "new_note": "First line\nSecond line"
            })
        expected = "[12/16/26 10:22 AM] First line\nSecond line\n\nOld note"
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()["notes"], expected)
        self.assertEqual(self.cursor.execute.call_args.args[1], (expected, 7, "Old note"))
        self.assertIn("UPDATE jobs SET notes", self.cursor.execute.call_args.args[0])
        self.assertIn("job_id = %s AND COALESCE(notes, '') = %s", self.cursor.execute.call_args.args[0])
        self.conn.commit.assert_called_once()

    def test_multiple_new_notes_are_newest_first(self):
        with patch.object(self.module, "datetime", wraps=datetime) as clock:
            clock.now.return_value = datetime(2026, 12, 16, 10, 0)
            response = self.client.post("/notes", json={"sid": 7, "original": "Legacy", "existing": "Legacy", "new_note": "First"})
            previous = response.get_json()["notes"]
            clock.now.return_value = datetime(2026, 12, 16, 11, 0)
            response = self.client.post("/notes", json={"sid": 7, "original": previous, "existing": previous, "new_note": "Second"})
        self.assertEqual(response.get_json()["notes"], "[12/16/26 11:00 AM] Second\n\n[12/16/26 10:00 AM] First\n\nLegacy")
        self.assertEqual(self.cursor.execute.call_args.args[1][2], previous)

    def test_first_note_and_preserve_original_line_endings(self):
        with patch.object(self.module, "datetime", wraps=datetime) as clock:
            clock.now.return_value = datetime(2026, 12, 16, 15, 5)
            response = self.client.post("/notes", json={"sid": 7, "original": "", "existing": "", "new_note": "New"})
            self.assertEqual(response.get_json()["notes"], "[12/16/26 03:05 PM] New")
            response = self.client.post("/notes", json={"sid": 7, "original": "Old\r\ntext", "existing": "Old\ntext", "new_note": "New"})
            self.assertEqual(response.get_json()["notes"], "[12/16/26 03:05 PM] New\n\nOld\ntext")
            self.assertEqual(self.cursor.execute.call_args.args[1][2], "Old\r\ntext")

    def test_notes_conflict_and_invalid_input(self):
        response = self.client.post("/notes", json={"sid": 7, "original": "", "existing": "", "new_note": None})
        self.assertEqual(response.status_code, 400)
        self.cursor.execute.assert_not_called()
        self.cursor.rowcount = 0
        response = self.client.post("/notes", json={"sid": 7, "original": "old", "existing": "old", "new_note": "new"})
        self.assertEqual(response.status_code, 409)
        self.conn.rollback.assert_called_once()
        self.conn.commit.assert_not_called()

    def test_query_errors_are_visible(self):
        self.cursor.execute.side_effect = Exception("database unavailable")
        try:
            response = self.client.get("/priority")
            self.assertIn("database unavailable", response.get_data(as_text=True))
            self.conn.rollback.assert_called_once()
        finally:
            self.cursor.execute.side_effect = None


if __name__ == "__main__":
    unittest.main()
