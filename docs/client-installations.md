# Independent local installations

From the canonical Git checkout, choose a new destination outside the source checkout and an unused base port:

```sh
npm run client:create -- /absolute/path/New-Barbershop 61000
```

The exporter reserves five consecutive ports for PostgreSQL, Mailpit HTTP, Mailpit SMTP, Fastify and Next.js. It creates a new installation identity and Compose project, generates private credentials, and copies tracked regular source files. It excludes Git history, local metadata, environment files, dumps, uploads and backups, and rejects symlinks. It neither copies a database nor starts services. Export from a checkout in which the source files intended for distribution are tracked.

The generated `INSTALLATION.md` lists the new addresses. From the new directory, run `npm ci`, `npm run infra:up`, `npm run db:migrate`, `npm run client:initialize` and `npm run auth:init`. Then run `npm run dev:api` and `npm run client:web` in separate terminals. The initializer verifies the installation identity and requires empty business, catalog and customer records. It creates only the placeholder business entry. Use [local demo setup](local-setup.md) for fictional seed data instead.

Each installation owns its database volume and credentials. This exporter prepares local environments. See [deployment considerations](DEPLOYMENT.md) for production requirements.
