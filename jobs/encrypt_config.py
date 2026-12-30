import json
import os
from getpass import getpass
from cryptography.fernet import Fernet

BASE_DIR = os.path.abspath(os.path.dirname(__file__))
KEY_PATH = os.path.join(BASE_DIR, "secret.key")
CONFIG_PATH = os.path.join(BASE_DIR, "config.json")


def main():
    if os.path.exists(KEY_PATH):
        with open(KEY_PATH, "rb") as kf:
            key = kf.read().strip()
        print(f"Using existing encryption key: {KEY_PATH}")
    else:
        key = Fernet.generate_key()
        with open(KEY_PATH, "wb") as kf:
            kf.write(key)
        print(f"Generated new encryption key: {KEY_PATH}")

    cipher = Fernet(key)

    host = ""
    while not host:
        host = input("PostgreSQL Host: ").strip()
    port = input("PostgreSQL Port [5432]: ").strip() or "5432"
    database = ""
    while not database:
        database = input("Database Name: ").strip()
    user = ""
    while not user:
        user = input("Database User: ").strip()

    plain_password = ""
    while not plain_password:
        plain_password = getpass("PostgreSQL Password: ").strip()

    encrypted_password = cipher.encrypt(plain_password.encode("utf-8")).decode("utf-8")

    config_data = {
        "host": host,
        "port": port,
        "database": database,
        "user": user,
        "encrypted_password": encrypted_password
    }

    with open(CONFIG_PATH, "w", encoding="utf-8") as cf:
        json.dump(config_data, cf, indent=4)

    print(f"\nSaved encrypted database config to: {CONFIG_PATH}")
    print("IMPORTANT: Add 'secret.key' and 'config.json' to .gitignore and restrict file permissions on 'secret.key'.")


if __name__ == "__main__":
    main()
