# Google Apps Script source mirror

Snapshot pulled from the current Apps Script editor on 2026-12-19. The unredacted source matched deployed version 99 byte-for-byte across all 35 project files.

This public mirror moves secret values out of source. In `Code.js`, `OPENROUTER_API_KEY`, `BASS_API_KEY`, `OPENCODE_API_KEY`, `GEMINI_API_KEY`, `ANALYTICS_ENDPOINT`, and `SLACK_WEBHOOK_URL` are read from Apps Script Script Properties. Configure those properties before deploying this mirror. The live GAS project and its Script Properties were not changed by this export.

The current live project remains deployed at version 99. This folder is a source snapshot and does not change the GitHub Pages app entry.