# Preparing a release

This repository uses a different backend from the original ActiveJobsTracker repository. Do not deploy its ZIP or assume its packaging script and CI are available here. This repository currently has no release packaging script or automated deployment manifest.

1. Confirm the intended commit is in this repository. Check that `VERSION`, `jobs\VERSION`, the README and [changelog](CHANGELOG.md) agree.
2. Run the [automated tests](TESTING.md) and review the sGIS-specific [database requirements](DATABASE.md).
3. Prepare an access-controlled staging directory using files from the intended sGIS commit: `jobs\WebTableViewer.py`, `jobs\VERSION`, the complete `jobs\static` and `jobs\templates` directories, and `requirements.txt`. Include `jobs\encrypt_config.py` only if needed for a new installation; include documentation and screenshots for reference if desired.
4. Do **not** include `jobs\config.json`, `jobs\secret.key` or other credentials in a release archive or upload them as artifacts. The sGIS branch historically tracked configuration and key files; an explicit allowlist is essential. Preserve the target's existing matching pair.
5. Record the source commit and hashes of the staged files, and check them against the intended source before deployment. An archive can be created from the verified staging directory according to your organization's release process; no automatic manifest is supplied by this branch.

Follow [deployment and rollback](DEPLOYMENT.md), preserving the existing IIS configuration and server environment. A Git tag or ZIP is not created by these instructions.
