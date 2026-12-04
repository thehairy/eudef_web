# Website-Image für den Root-Server. Build aus dem Repo-Wurzelverzeichnis:
#   docker compose --profile app build
# Beim Start werden zuerst die Migrationen eingespielt, dann startet der Nitro-Server.

FROM node:26-slim AS build
WORKDIR /repo
# Node 26 bringt kein Corepack mehr mit
RUN npm install -g pnpm@12.26.0
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/web/package.json apps/web/
COPY packages/db/package.json packages/db/
COPY packages/domain/package.json packages/domain/
COPY packages/ui-tokens/package.json packages/ui-tokens/
COPY tools/import/package.json tools/import/
COPY tools/accounts/package.json tools/accounts/
RUN pnpm install --frozen-lockfile --ignore-scripts
COPY . .
RUN pnpm --filter @eudef/web exec nuxt prepare \
  && pnpm --filter @eudef/web build \
  && pnpm --filter @eudef/db deploy --prod /out/db

FROM node:26-slim
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
WORKDIR /app
COPY --from=build /repo/apps/web/.output ./web
COPY --from=build /out/db ./db
USER node
EXPOSE 3000
CMD ["sh", "-c", "DATABASE_URL=\"$NUXT_DATABASE_URL\" node db/src/migrate.ts && exec node web/server/index.mjs"]
