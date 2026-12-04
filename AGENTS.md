# Project Agent Instructions (`DC-Post`)

## Superpowers Skills (Mandatory)
This repository includes the full **Superpowers** skill suite in `.agents/skills/`.
Before implementing or editing any code, you MUST read and follow:
- `.agents/skills/test-driven-development/SKILL.md` (Write failing unit tests FIRST, verify fail, implement minimal code, verify pass)
- `.agents/skills/executing-plans/SKILL.md`
- `.agents/skills/verification-before-completion/SKILL.md` (Run `go test ./...` and confirm fresh passing output before claiming done)
- `.agents/skills/systematic-debugging/SKILL.md` (Whenever a test or build fails)

## Strict Microservice Scope & Boundaries
1. **Folder Boundary:** ALL source code (Backend Go + Frontend React), tests, migrations, Docker files, and config MUST live inside `manager-product-and-warehouse/` (Backend at root of `manager-product-and-warehouse/`, Frontend inside `manager-product-and-warehouse/frontend/`). Never modify files outside `manager-product-and-warehouse/` unless explicitly instructed.
2. **Database Rules (Shared PostgreSQL `dc_post`):**
   - PostgreSQL is deployed via Docker Desktop (`manager-product-and-warehouse/docker-compose.yml`).
   - **NO `FOREIGN KEY` constraints (`REFERENCES ...`) and NO `CHECK` constraints between/on tables in SQL migrations.** Only `PRIMARY KEY`, `UNIQUE` (on business codes and `(warehouse_id, product_id)`), and `NOT NULL`.
   - Enforce all referential integrity and business rules in Go (`internal/usecase/`).
   - Table `orders` MUST include `warehouse_id INTEGER NOT NULL`.
   - Table `shipments` uses `delivered_at TIMESTAMPTZ NULL`.
   - Table `order_status_history` uses `change_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`.
3. **Docker Networking (Full Stack):**
   - `postgres`, `migrate`, `api`, and `frontend` share the internal Docker network `dc-post-net` in `manager-product-and-warehouse/docker-compose.yml`.
   - `frontend` (Nginx) exposes `3000:80` to localhost and reverse-proxies `/api/` and `/health` to `http://api:8082` over `dc-post-net`.
4. **Specs to follow strictly:**
   - `manager-product-and-warehouse/docs/01_SRS_Specification.md`
   - `manager-product-and-warehouse/docs/02_System_And_Database_Design.md`
   - `manager-product-and-warehouse/docs/03_Folder_And_Code_Architecture.md`
   - `manager-product-and-warehouse/docs/04_API_Specification.md`
   - `manager-product-and-warehouse/docs/05_Implementation_Plan.md`
   - `manager-product-and-warehouse/docs/06_Codex_Execution_Plan.md`
   - `manager-product-and-warehouse/docs/07_Frontend_Codex_Plan.md`
