# AI Asset Assistant — workflow contract

## Example request
"Create a low-poly sci-fi crate with blue metal panels and orange glowing details."

## Expected safe workflow
1. Parse intent and identify asset category.
2. Ask for missing critical constraints only (for example target style or dimensions).
3. Propose a recipe and list planned operations.
4. Prefer offline procedural geometry/material operations when sufficient.
5. If external text-to-3D is needed, identify provider and request user approval before sending prompt/reference data.
6. Receive provider output into a quarantine/import staging area.
7. Validate file type, size and model structure.
8. Import through AETHER Asset Service.
9. Display provenance and license status.
10. Save asset and record transaction.

## Never
- execute provider-returned scripts;
- trust filenames or metadata as safe;
- silently upload project files;
- claim generated output is production-ready without inspection;
- invent a license or commercial usage rights.
