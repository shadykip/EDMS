# VaultDMS — Enterprise Document Management System

VaultDMS is a self-hosted, zero-client-installation Document Management System built with **Laravel 12 (PHP 8.4)**, **PostgreSQL**, **MinIO**, **Redis**, and **React 19 + TypeScript + Tailwind CSS v4**. Designed around **Security by Design** principles, it separates encrypted binary storage from relational metadata, enforces Relationship-Based Access Control (ReBAC), and records every action in an append-only audit trail.

---

## Key Capabilities

### Security & Storage Architecture

- **Decoupled Object Storage:** File binaries are stored in private MinIO S3-compatible buckets and streamed to the browser via short-lived (60-second) pre-signed URLs proxied through Nginx (`/storage-vault/`).
- **Magic-Byte Validation & Integrity:** Uploads are verified by binary magic bytes (up to 50 MB), hashed with **SHA-256** on every immutable revision, and indexed with UUIDv7 primary keys.
- **Atomic Document Identifiers:** Concurrent uploads generate collision-free yearly reference codes (`DOC-YYYY-NNNN`) via PostgreSQL sequences and locks.
- **Immutable Audit Trail:** A PostgreSQL trigger blocks `UPDATE` and `DELETE` operations on `audit_logs`, guaranteeing tamper-evident compliance logging for views, downloads, status transitions, moves, and permission changes.

### Governance & Workflows

- **Approval State Machine:** Enforces valid lifecycle transitions (`draft` -> `pending_approval` -> `approved` -> `archived`), requiring explicit rejection notes when returning documents to Draft.
- **Immutable Versioning & Rollback:** Committing a new file revision appends an immutable version (`v2.0`, `v3.0`, etc.) without overwriting historical binaries and allows pointer rollback while in `Draft` state.
- **Full-Text Search:** Native PostgreSQL `tsvector` + GIN indexing ranks matches across reference codes, titles, descriptions, and extracted document text.

### Drive Workspace & ReBAC Permissions

- **Hierarchical Folder Workspace:** Google Drive–inspired layout featuring a persistent expandable directory tree, clickable ancestor breadcrumbs, folder cards with item counts, list/grid view switching, and drag-and-drop or modal-based relocation (`Move to...`) with cycle detection.
- **Granular Access Control:** Supports explicit `view` and `manage` grants for individual workspace users or entire departments at both the folder level (cascading to children) and individual document level.
- **Recently Viewed Feed:** Surfaces each user's most recently inspected documents derived from audit activity and filtered by active ReBAC permissions.

---

## System Architecture

```text
Browser (React 19 SPA)
        |
        v
  Nginx Reverse Proxy (:8090)
   |-- /               --> React Static Bundle (Vite)
   |-- /api/*          --> PHP 8.4-FPM (Laravel 12 + Sanctum)
   +-- /storage-vault/ --> MinIO S3 Pre-Signed Object Stream
                                 |
        +------------------------+------------------------+
        v                        v                        v
  PostgreSQL 16              MinIO Vault               Redis 7
(Metadata, ReBAC,        (Encrypted Binaries,     (Queues & Rate
 tsvector, Audit Log)     Immutable Versions)        Limiting)
```

---

## Tech Stack

| Layer                      | Technologies                                                                       |
| :------------------------- | :--------------------------------------------------------------------------------- |
| **Backend**                | PHP 8.4-FPM, Laravel 12, Laravel Sanctum, League Flysystem S3                      |
| **Database & Search**      | PostgreSQL (UUIDv7, `tsvector` + GIN full-text search, append-only audit triggers) |
| **Object Storage & Cache** | MinIO (S3-compatible), Redis (queues, caching, rate limiting)                      |
| **Frontend**               | React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Lucide Icons            |
| **Infrastructure**         | Docker Compose, Nginx reverse proxy                                                |

---

## Quick Start

### 1. Clone & Configure Environment

```bash
git clone <your-repo-url> dms-platform
cd dms-platform
cp backend/.env.example backend/.env
```

### 2. Boot the Docker Stack

```bash
docker compose up -d --build
```

### 3. Initialize Laravel, Database & Storage

```bash
docker compose exec app composer install
docker compose exec app php artisan key:generate
docker compose exec app php artisan migrate --seed
```

### 4. Build the Frontend SPA

```bash
docker run --rm -u 1000:1000 -v "$(pwd)/frontend":/app -w /app node:22-alpine npm ci
docker run --rm -u 1000:1000 -v "$(pwd)/frontend":/app -w /app node:22-alpine npm run build
docker compose exec nginx nginx -s reload
```

Open **`http://localhost:8090`** in your browser.

---

## API Reference (Protected via `auth:sanctum`)

| Method   | Endpoint                                       | Description                                                                      |
| :------- | :--------------------------------------------- | :------------------------------------------------------------------------------- |
| `POST`   | `/api/auth/login`                              | Authenticate and issue a Sanctum bearer token                                    |
| `GET`    | `/api/auth/me`                                 | Retrieve current user profile, role, and department                              |
| `POST`   | `/api/auth/logout`                             | Revoke active access token                                                       |
| `GET`    | `/api/users`                                   | List workspace users and departments for ACL selectors                           |
| `GET`    | `/api/folders`                                 | List accessible folders (`?all=1` for full tree, `?parent_id=` for children)     |
| `POST`   | `/api/folders`                                 | Create a new root directory or subfolder                                         |
| `PATCH`  | `/api/folders/{folder}/move`                   | Move a folder to a new parent (enforces permissions & prevents cycles)           |
| `GET`    | `/api/documents`                               | Search and filter documents (`q`, `status`, `folder_id`, `root_only`, `tag`)     |
| `GET`    | `/api/documents/recent`                        | Fetch the authenticated user's 12 most recently viewed documents                 |
| `POST`   | `/api/documents`                               | Register a new document (up to 50 MB) and generate `DOC-YYYY-NNNN`               |
| `GET`    | `/api/documents/{document}`                    | Fetch document metadata, version history, and log `document.viewed`              |
| `PATCH`  | `/api/documents/{document}/move`               | Move a document to another folder or root vault                                  |
| `POST`   | `/api/documents/{document}/versions`           | Upload an immutable revision and return state to `draft`                         |
| `POST`   | `/api/documents/{document}/status`             | Transition workflow status (`draft`, `pending_approval`, `approved`, `archived`) |
| `POST`   | `/api/documents/{document}/rollback/{version}` | Revert active HEAD pointer to an earlier version (in `draft` state)              |
| `GET`    | `/api/documents/{document}/presigned-url`      | Generate a 60-second pre-signed inline preview or download URL                   |
| `GET`    | `/api/documents/{document}/audit-logs`         | Retrieve chronological immutable audit records for the document                  |
| `GET`    | `/api/permissions`                             | List active user/department grants on a folder or document                       |
| `POST`   | `/api/permissions`                             | Grant `view` or `manage` access to a user or department                          |
| `DELETE` | `/api/permissions/{permission}`                | Revoke an active access grant                                                    |

---

## Project Structure

```text
dms-platform/
├── backend/
│   ├── app/
│   │   ├── Http/Controllers/Api/   # Auth, Document, Folder, Permission controllers
│   │   ├── Models/                 # Document, DocumentVersion, Folder, ResourcePermission, AuditLog
│   │   └── Services/               # DocumentStorageService, DocumentWorkflowService, PermissionService
│   ├── database/migrations/        # PostgreSQL schema, GIN indexes, immutable audit triggers
│   └── routes/api.php              # Sanctum-authenticated REST API routes
├── frontend/
│   └── src/
│       ├── api/client.ts           # Typed API client & domain interfaces
│       ├── components/
│       │   ├── common/             # AccessControlPanel, MoveItemModal, StatusBadge, FileTypeIcon
│       │   ├── documents/          # DocumentTable (List/Grid + Folder cards), DocumentDrawer, UploadModal
│       │   └── layout/             # Sidebar (Drive tree + Queues), Topbar (Breadcrumbs + Search)
│       └── pages/                  # LoginPage, RepositoryPage
├── docker/                         # Nginx config, PHP-FPM Dockerfile & uploads.ini (50M)
└── docker-compose.yml              # Multi-container orchestration
```
