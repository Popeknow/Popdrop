# Popdrop Cloud Storage — Starter MVP

Private cloud-storage starter with a 100 GB default quota per account, responsive web UI, first-account setup, login, folder organization, upload, download, delete, and cross-device access through the same account.

## Important status

This is a deployable starter application, not an already-hosted cloud service. It stores file bytes on the server's persistent disk (`storage/`) and metadata/sessions in SQLite (`data/`). To make it available over the internet, deploy it to a server with persistent storage, a domain, HTTPS, backups, and enough disk capacity. The 100 GB quota is a per-account application limit; it does not provision 100 GB of hosting automatically.

The first account created through the setup screen is the only account-creation route in this MVP. This matches the initial private-account design. Do not expose an unprotected setup route after account creation.

## Requirements

- Node.js 20 or newer
- Persistent disk with at least the capacity you intend to offer
- HTTPS reverse proxy for production (Caddy or Nginx)

## Run locally

```bash
cp .env.example .env
# Edit .env and set SESSION_SECRET to a long random string
npm install
npm start
```

Open `http://localhost:3000`. Create the first private account. The initial quota is 100 GiB. Set `QUOTA_GB` to change it.

## Production checklist

1. Set `NODE_ENV=production`, a unique `SESSION_SECRET` (32+ random characters), and `BASE_URL` to your HTTPS domain.
2. Mount persistent volumes for both `DATA_DIR` and `STORAGE_DIR`.
3. Configure HTTPS and a request/body-size limit at the reverse proxy that permits the file sizes you intend to support.
4. Back up both directories together. Test restore procedures.
5. Monitor disk space, database health, and server logs.
6. Consider object storage (S3-compatible) for larger deployments, lifecycle/versioning, malware scanning, audit logs, and stronger operational controls.

## Current MVP limitations

- Storage is on the host's disk; no cloud provider bucket has been provisioned.
- Transfer currently works by uploading to the private account and downloading from the same account on another device. QR pairing and direct peer-to-peer transfer are not implemented yet.
- Folder creation, browsing, upload, download, and delete are implemented. Rename, move, recycle bin, sharing links, multi-factor authentication, and end-to-end encryption are not implemented.
- HTTPS is mandatory for safe internet deployment. The app uses secure session cookies in production.
- The app has a 10 GB per-file upload limit in this starter. Reverse-proxy limits may need adjustment.
