# COURT KINGZ Platform: Source Code, Design Assets, and Documentation Handoff

This directory contains the handoff reference for the COURT KINGZ platform, providing an organized view of the source code, design assets, and technical documentation for any reviewing agent or contributor.

## Handoff Contents

1. **Source Code & Core Platform**
   - Main web application and foundation modules: `site/foundations/`
   - Statistical prop board and scoring engine: `site/court-kings/`
   - Backend API and routing: `server.mjs`
   - Companion tests: `tests/` and `scripts/`

2. **Design Assets & Artwork**
   - Unpacked AI design assets & review inbox: `art-inbox/`
   - Served graphics, web assets, and fallback art: `site/art/` and `site/assets/`

3. **Documentation & Specifications**
   - Developer handovers and technical architecture: `docs/DEVELOPMENT.md`
   - Challenge and foundation specifications: `docs/foundations/BUILD-HANDOFF.md`
   - Art asset structure & guidelines: `docs/foundations/ART-ASSETS.md`

## Quick Summary
- **Primary Tech Stack:** Node.js backend (`server.mjs`), static HTML/JS frontend with modern CSS foundations (`site/foundations/`), and custom statistical prop engines (`site/court-kings/`).
- **Integration:** Follows strict separation between compiled production output and feature-branch development workflows as defined in `docs/DEVELOPMENT.md`.
