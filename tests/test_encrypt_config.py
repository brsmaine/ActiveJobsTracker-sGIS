import importlib.util
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from cryptography.fernet import Fernet


MODULE_PATH = Path(__file__).resolve().parents[1] / "jobs" / "encrypt_config.py"
spec = importlib.util.spec_from_file_location("encrypt_config", MODULE_PATH)
encrypt_config = importlib.util.module_from_spec(spec)
spec.loader.exec_module(encrypt_config)


class EncryptConfigTests(unittest.TestCase):
    def test_requires_explicit_connection_settings_and_encrypts_password(self):
        with tempfile.TemporaryDirectory() as directory:
            config_path = Path(directory) / "config.json"
            key_path = Path(directory) / "secret.key"
            answers = ["", "db.example.test", "", "", "jobs", "", "app_user"]
            with patch.object(encrypt_config, "CONFIG_PATH", str(config_path)), \
                    patch.object(encrypt_config, "KEY_PATH", str(key_path)), \
                    patch("builtins.input", side_effect=answers), \
                    patch.object(encrypt_config, "getpass", side_effect=["", "test-password"]), \
                    patch("builtins.print"):
                encrypt_config.main()

            config = json.loads(config_path.read_text(encoding="utf-8"))
            self.assertEqual(config["host"], "db.example.test")
            self.assertEqual(config["port"], "5432")
            self.assertEqual(config["database"], "jobs")
            self.assertEqual(config["user"], "app_user")
            password = Fernet(key_path.read_bytes()).decrypt(config["encrypted_password"].encode())
            self.assertEqual(password, b"test-password")


if __name__ == "__main__":
    unittest.main()
