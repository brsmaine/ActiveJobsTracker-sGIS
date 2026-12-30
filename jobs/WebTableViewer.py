import os
import json
import re
from contextlib import contextmanager
from datetime import datetime
from flask import Flask, render_template, request, jsonify
import psycopg2
from psycopg2.extras import RealDictCursor
from psycopg2.pool import ThreadedConnectionPool
from cryptography.fernet import Fernet
from waitress import serve

BASE_DIR = os.path.abspath(os.path.dirname(__file__))
TEMPLATE_DIR = os.path.join(BASE_DIR, "templates")
CONFIG_PATH = os.path.join(BASE_DIR, "config.json")
KEY_PATH = os.path.join(BASE_DIR, "secret.key")

app = Flask(__name__, template_folder=TEMPLATE_DIR)


def load_db_config():
    if not os.path.exists(KEY_PATH):
        raise FileNotFoundError(
            f"Encryption key not found at {KEY_PATH}. Run encrypt_config.py first."
        )
    if not os.path.exists(CONFIG_PATH):
        raise FileNotFoundError(
            f"Configuration file not found at {CONFIG_PATH}. Run encrypt_config.py first."
        )

    with open(KEY_PATH, "rb") as key_file:
        key = key_file.read().strip()

    with open(CONFIG_PATH, "r", encoding="utf-8") as cfg_file:
        cfg = json.load(cfg_file)

    fernet = Fernet(key)
    decrypted_password = fernet.decrypt(cfg["encrypted_password"].encode("utf-8")).decode("utf-8")

    return {
        "host": cfg["host"],
        "port": str(cfg.get("port", "5432")),
        "database": cfg["database"],
        "user": cfg["user"],
        "password": decrypted_password,
    }


DB_CONFIG = load_db_config()
db_pool = ThreadedConnectionPool(minconn=1, maxconn=10, **DB_CONFIG)


@contextmanager
def get_db_conn():
    conn = db_pool.getconn()
    try:
        yield conn
    finally:
        db_pool.putconn(conn)


with open(os.path.join(BASE_DIR, "VERSION"), "r", encoding="utf-8") as version_file:
    APP_VERSION = version_file.read().strip()


@app.context_processor
def inject_app_version():
    return {"app_version": APP_VERSION}


def get_env_context():
    db_name = DB_CONFIG.get("database", "UNKNOWN")
    upper_db = db_name.upper()
    if "PRD" in upper_db or "PROD" in upper_db:
        return {"db_name": db_name, "env_label": "PRD", "env_class": "prd-badge"}
    return {"db_name": db_name, "env_label": "DEV", "env_class": "dev-badge"}


TRACKER_FROM = """
    FROM v_brs_jobs_tracker AS tracker
    JOIN job_status AS status ON status.job_id = tracker.sid
    JOIN jobs AS job ON job.job_id = tracker.sid
    LEFT JOIN contacts AS folder_contact ON folder_contact.contact_id = job.folder_contact_id
    WHERE tracker.active IS TRUE
"""
TRACKER_ORDER = """
    ORDER BY CASE WHEN status.priority BETWEEN 1 AND 20 THEN 0
                  WHEN status.priority IS NULL THEN 2 ELSE 1 END,
             CASE WHEN status.priority BETWEEN 1 AND 20 THEN status.priority END ASC,
             CASE WHEN status.priority IS NOT NULL AND status.priority NOT BETWEEN 1 AND 20
                  THEN status.priority END ASC,
             tracker.job_no DESC
"""
SQL_QUERY = """
    SELECT tracker.*, status.priority,
           tracker.client_name AS primary_contact,
           folder_contact.contact_name AS folder_name
""" + TRACKER_FROM + TRACKER_ORDER
PRIORITY_QUERY = """
    SELECT tracker.sid, tracker.job_no, status.priority,
           tracker.client_name AS primary_contact,
           folder_contact.contact_name AS folder_name,
           tracker.highlighted_col AS status, tracker.is_there_a_deadline, job.notes
""" + TRACKER_FROM + TRACKER_ORDER

BOOLEAN_FIELDS = {
    "active", "drone", "wetlands", "schedule_chris", "res_dept", "field_work",
    "cad", "res_dept_2", "chris_2nd_visit", "cad_changes",
    "review_by_nick", "back_to_cad_or_research", "nicholas_review_2",
    "prelim_to_client", "response_client", "remove_prelim",
    "invoicing", "finalize_plan", "close_case_gis",
    "three_copies", "file_w_registry"
}
DATE_FIELDS = {"start_date", "is_there_a_deadline", "date_file_closed"}
ALLOWED_UPDATE_FIELDS = BOOLEAN_FIELDS | DATE_FIELDS | {"highlighted_col"}
PRIORITY_LEVELS = tuple(range(1, 21))
NOTE_TIMESTAMP_PATTERN = re.compile(r"(?m)^\[(\d{2}/\d{2}/\d{2} \d{2}:\d{2} (?:AM|PM))\] ")


def latest_note_timestamp(notes):
    timestamps = []
    for match in NOTE_TIMESTAMP_PATTERN.finditer(notes or ""):
        try:
            timestamps.append(datetime.strptime(match.group(1), "%m/%d/%y %I:%M %p").timestamp())
        except ValueError:
            continue
    return max(timestamps) if timestamps else None


def serialize_row(row):
    out = dict(row)
    for field in DATE_FIELDS:
        val = out.get(field)
        out[field] = val.strftime("%Y-%m-%d") if val else ""
    return out


@app.route("/")
def index():
    env_ctx = get_env_context()
    try:
        with get_db_conn() as conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute(SQL_QUERY)
                rows = cur.fetchall()
                return render_template("index.html", rows=rows, error=None, **env_ctx)
    except Exception as e:
        return render_template("index.html", rows=[], error=str(e), **env_ctx)


@app.route("/priority")
def priority_page():
    env_ctx = get_env_context()
    try:
        with get_db_conn() as conn:
            try:
                with conn.cursor(cursor_factory=RealDictCursor) as cur:
                    cur.execute(PRIORITY_QUERY)
                    rows = cur.fetchall()
            except Exception:
                conn.rollback()
                raise
        server_time = datetime.now().timestamp()
        for row in rows:
            row['note_timestamp'] = latest_note_timestamp(row.get('notes'))
        return render_template("priority.html", rows=rows, error=None, priority_levels=PRIORITY_LEVELS, server_time=server_time, **env_ctx)
    except Exception as e:
        return render_template("priority.html", rows=[], error=str(e), priority_levels=PRIORITY_LEVELS, server_time=None, **env_ctx)


@app.route("/api/jobs", methods=["GET"])
def api_jobs():
    try:
        with get_db_conn() as conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute(SQL_QUERY)
                rows = [serialize_row(r) for r in cur.fetchall()]
                return jsonify({"success": True, "rows": rows})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/priority/update", methods=["POST"])
def update_priority():
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or not all(key in data for key in ("sid", "value", "original")):
        return jsonify({"success": False, "error": "Invalid priority payload"}), 400

    row_sid = data["sid"]
    value = data["value"]
    original = data["original"]
    if (row_sid is None or
            (value is not None and (type(value) is not int or value not in PRIORITY_LEVELS)) or
            (original is not None and (type(original) is not int or not -(2 ** 31) <= original < 2 ** 31))):
        return jsonify({"success": False, "error": "Invalid priority payload"}), 400

    try:
        with get_db_conn() as conn:
            try:
                with conn.cursor() as cur:
                    cur.execute(
                        "UPDATE job_status SET priority = %s "
                        "WHERE job_id = %s AND priority IS NOT DISTINCT FROM %s;",
                        (value, row_sid, original),
                    )
                    if cur.rowcount != 1:
                        conn.rollback()
                        return jsonify({"success": False, "error": "Priority changed or the job no longer exists. Reload the page before saving."}), 409
                    conn.commit()
                return jsonify({"success": True})
            except Exception as e:
                conn.rollback()
                return jsonify({"success": False, "error": str(e)}), 500
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/notes", methods=["POST"])
def save_notes():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"success": False, "error": "Invalid notes payload"}), 400

    row_sid = data.get("sid")
    original = data.get("original")
    existing = data.get("existing")
    new_note = data.get("new_note")
    if row_sid is None or not all(isinstance(value, str) for value in (original, existing, new_note)):
        return jsonify({"success": False, "error": "Invalid notes payload"}), 400

    if new_note.strip():
        timestamp = datetime.now().strftime("%m/%d/%y %I:%M %p")
        separator = "\n\n" if existing else ""
        notes = f"[{timestamp}] {new_note.strip()}{separator}{existing}"
    else:
        notes = existing

    try:
        with get_db_conn() as conn:
            try:
                with conn.cursor() as cur:
                    cur.execute(
                        "UPDATE jobs SET notes = %s "
                        "WHERE job_id = %s AND COALESCE(notes, '') = %s;",
                        (notes, row_sid, original),
                    )
                    if cur.rowcount != 1:
                        conn.rollback()
                        return jsonify({"success": False, "error": "Notes changed or the job no longer exists. Reload the page before saving."}), 409
                    conn.commit()
                return jsonify({"success": True, "notes": notes,
                                "note_timestamp": latest_note_timestamp(notes),
                                "server_time": datetime.now().timestamp()})
            except Exception as e:
                conn.rollback()
                return jsonify({"success": False, "error": str(e)}), 500
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/update", methods=["POST"])
def update_job():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"success": False, "error": "Invalid JSON payload"}), 400

    row_sid = data.get("sid")
    field = data.get("field")
    value = data.get("value")

    if row_sid is None:
        return jsonify({"success": False, "error": "Missing sid"}), 400

    if field not in ALLOWED_UPDATE_FIELDS:
        return jsonify({"success": False, "error": "Invalid field"}), 400

    if "value" not in data:
        return jsonify({"success": False, "error": "Missing value"}), 400

    if field in BOOLEAN_FIELDS:
        db_value = bool(value)
    elif field in DATE_FIELDS:
        db_value = value if value else None
    elif field == "highlighted_col":
        if value is not None and value not in BOOLEAN_FIELDS:
            return jsonify({"success": False, "error": "Invalid highlight column"}), 400
        db_value = value

    try:
        with get_db_conn() as conn:
            try:
                with conn.cursor() as cur:
                    cur.execute(
                        f"UPDATE job_status SET {field} = %s WHERE job_id = %s;",
                        (db_value, row_sid),
                    )
                    updated_count = cur.rowcount
                    if updated_count != 1:
                        conn.rollback()
                        if updated_count == 0:
                            return jsonify({"success": False, "error": "Job status not found"}), 404
                        return (
                            jsonify({"success": False, "error": "Multiple job status records found"}),
                            409,
                        )
                    if field == "is_there_a_deadline" and db_value is None:
                        cur.execute(
                            "UPDATE jobs SET date_due = NULL WHERE job_id = %s;",
                            (row_sid,),
                        )
                        if cur.rowcount != 1:
                            conn.rollback()
                            return jsonify({"success": False, "error": "Job not found"}), 404
                    conn.commit()
                return jsonify({"success": True})
            except Exception as e:
                conn.rollback()
                return jsonify({"success": False, "error": str(e)}), 500
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


if __name__ == "__main__":
    serve(app, host="127.0.0.1", port=5000)
