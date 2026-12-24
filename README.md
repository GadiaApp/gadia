# Gadia

Web application of Gadia, an open-source school-life software. It talks to
[gadia-api](https://github.com/GadiaApp/gadia-api) and uses the components of
[aether-ui](https://github.com/GadiaApp/aether-ui).

## Development

Needs Node 24 and bun. The API must listen on `http://localhost:3333`, with
`APP_URL=http://localhost:4200`.

```bash
bun install
bun start
```

The application is then on `http://localhost:4200`.

## Types of the API

`src/app/core/api.types.ts` is copied from `gadia-api`, at the revision written in
`apiRevision` of `package.json`. After a change of this revision:

```bash
bun run api:types
```

## Checks

```bash
bun run format:check
bun run lint
bun run test
bun run build
```

The end-to-end tests drive the built application with the real API and a fictional school.
They empty the database `gadia_e2e`, so give them a throwaway server:

```bash
docker run -d --name gadia-e2e-db -p 127.0.0.1:55439:5432 -e POSTGRES_USER=gadia \
  -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB=gadia_e2e postgres:18
bunx playwright install chromium
bun run build && DB_PORT=55439 DB_PASSWORD=unused bun run e2e
```

`E2E_ALL=1` adds Firefox and WebKit.

## Licence

AGPL-3.0-only
