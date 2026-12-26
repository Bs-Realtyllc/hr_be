# Multi-tenant: switching it on

With `MULTI_TENANT=true`, one backend and one frontend serve several companies. Each has its
own MySQL database, MongoDB database and file folder. With it off (the default),
the app works for one company exactly as before.

Everyone uses the same address, and the login decides the company: the app looks up which
company the email belongs to. Someone with the same email and password at two companies is
asked to choose. Each company can also get its own address; see the end of this page.

| | Production | Dev |
|---|---|---|
| Address, for every company | `hr.gitgi.com` | `dev-hr.gitgi.com` |
| Backend folder on the server | `/opt/hr-be/backend` | `/opt/hr-be-dev/backend` |
| Uploads | `/opt/hr-be` | `/opt/hr-be-dev` |
| Container | `hr-be-backend` | `hr-be-dev-backend` |
| nginx file (in `hr_fe`) | `nginx.conf` | `nginx.dev.conf` |

**Do dev first**, use it for a few days, then production. The commands below are for dev.

## Before you start

1. Back up MySQL, MongoDB and the uploads folder.
2. In the app, open Settings and check the list of sign-in domains. Login uses that list once
   this is on; until then it uses a fixed list: `gitgi.com`, `bsrealtyllc.com`, `gmail.com`,
   `student.ioepc.edu.np`. A missing domain locks those people out.
3. MySQL must accept encrypted connections. This should show `TLSv1.2,TLSv1.3`:
   `sudo mysql -e "SHOW VARIABLES LIKE 'tls_version'"`
4. Dev and production must not use the same MinIO buckets (`MINIO_*_BUCKET` in each
   `.env.production`).
5. The website must be built with `NEXT_PUBLIC_API_URL=/api` (a build argument in `hr_fe`).
   With a full address there, every company would see GITGI's name and logo.
   nginx already sends `/api/`, `/uploads/` and `/ws/` on this address to the backend.

## 1. MySQL user that may create companies

Run `sudo mysql`, with your own password in place of `CHANGE_ME`:

```sql
CREATE USER 'hr_provision_dev'@'%' IDENTIFIED BY 'CHANGE_ME';
GRANT ALL PRIVILEGES ON `hr\_master\_dev`.* TO 'hr_provision_dev'@'%';
GRANT ALL PRIVILEGES ON `hr\_dev\_tenant\_%`.* TO 'hr_provision_dev'@'%' WITH GRANT OPTION;
GRANT CREATE USER ON *.* TO 'hr_provision_dev'@'%';
```

On production use `hr_provision`, `hr\_master` and `hr\_tenant\_%`.

## 2. Settings

Add to `/opt/hr-be-dev/backend/.env.production`:

```bash
MULTI_TENANT=true
TENANT_URL_PATTERN=https://dev-hr.gitgi.com
TENANT_SECRET_KEY=          # openssl rand -hex 32. Keep a copy: without it no company can be opened
MASTER_DB_NAME=hr_master_dev
MASTER_DB_USER=hr_provision_dev
MASTER_DB_PASSWORD=CHANGE_ME
TENANT_DB_PREFIX=hr_dev_tenant_
TENANT_DB_USER_PREFIX=d_
```

On production leave out the two `TENANT_DB_` lines, and use `hr_master` and `https://hr.gitgi.com`.
`FRONTEND_URL` must be the same address.

## 3. Folder for the new companies' files

```bash
sudo mkdir -p /opt/hr-be-dev/uploads-tenants
sudo chown --reference=/opt/hr-be-dev/uploads /opt/hr-be-dev/uploads-tenants
```

## 4. Company list, then restart

`run` starts a separate short-lived container, so the site keeps working until the restart.

```bash
cd /opt/hr-be-dev/backend
docker compose -f docker-compose.dev.yml run --rm app node dist/src/db/migrate-master.js
docker compose -f docker-compose.dev.yml run --rm app node dist/src/db/register-tenant.js gitgi "GITGI"
```

```bash
docker compose -f docker-compose.dev.yml up -d --force-recreate
```

Everyone has to log in again once.

## 5. Create a company

```bash
docker exec hr-be-dev-backend node dist/src/db/create-tenant.js demo "Demo Company" "Admin Name" admin@demo.com
```

It prints the site address and the admin's first password, once.

## Switching it off again

Set `MULTI_TENANT=` in `.env.production` and run the `up -d --force-recreate` line again. The
original company continues with all its data, including anything added meanwhile. Other
companies cannot log in until it is on again; their data stays.

## Giving each company its own address later

For example `demo-hr.gitgi.com`. No company data changes.

1. In Cloudflare, add a DNS record for each address, with the same settings as `dev-hr`. Check
   that the certificate on the server covers it (`*.gitgi.com`):
   `sudo openssl x509 -in /etc/nginx/ssl/cloudflare-origin.pem -noout -ext subjectAltName`
2. Install the nginx file, which tells the backend the company of each address:

   ```bash
   sudo cp /etc/nginx/sites-available/dev-hr.gitgi.com ~/dev-hr.nginx.backup
   # copy hr_fe/nginx.dev.conf over /etc/nginx/sites-available/dev-hr.gitgi.com, then:
   sudo nginx -t && sudo systemctl reload nginx
   ```
3. Put each company's address in the `url` column of `tenants` in the master database.
4. Set `TENANT_URL_PATTERN=https://{slug}-devhr.gitgi.com` (production: `{slug}-hr.gitgi.com`)
   and run the `up -d --force-recreate` line again.

## Good to know

- Onboarding links contain `?company=<slug>`, because new hires have no login yet. A link
  without it is for the original company.
- "Request Access" goes to the company that accepts that email domain. If several do, or none,
  it goes to the original company.

- The Discord bot, n8n and job portal settings in `.env` only work for the original company.
- Google Calendar: every company connects its own account; `GOOGLE_REDIRECT_URI` stays as it is.
- Each deploy migrates the company list and then every company's database.
- Back up every `hr_tenant_*` database in MySQL and MongoDB, and `uploads-tenants`.
