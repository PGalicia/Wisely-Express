# Wisely

### Description:
A web application that takes your “spending money” and allocate it to the items you want to use the money on. This particular repo is for the BE side of the project. You can check the FE code [here](https://github.com/PGalicia/Wisely-Next).

[Check it out](https://wisely-next.vercel.app/demo)

### Running the API:
Requires Node.js 22.18 or later (it runs the TypeScript directly) and the `wisely` Postgres database.

```sh
cp .env.example .env   # fill in the database passwords and OWNER_SUB
npm install
npm run db:migrate     # creates the tables as wisely_admin and grants wisely_app read/write
npm start              # http://127.0.0.1:5001
```

The server only listens on `127.0.0.1`, and rejects requests (`421`) whose `Host` header is not `localhost:<PORT>`, `127.0.0.1:<PORT>` or a name in `ALLOWED_HOSTS`. That blocks DNS-rebinding attacks from web pages on this machine.

| Request | Body | Response |
| --- | --- | --- |
| `GET /data` | none | `200` with the `WishlistData` (`{ budget, items }`) |
| `PUT /data` | `WishlistData` as `application/json` | `200` with the saved data, or `400` with `{ error, issues: [{ path, message }] }` |

#### Authentication

Every `/data` request needs `Authorization: Bearer <access token>`, issued by Auth0 for one user, the owner:

| Situation | Response |
| --- | --- |
| No token, or a token that is malformed, expired, not RS256, or has the wrong signature, issuer or audience | `401` with a `WWW-Authenticate: Bearer` header |
| A valid token whose `sub` is not `OWNER_SUB` | `403` |
| A valid token for the owner | the response in the table above |
| Auth0's signing keys can't be fetched | `503` (try again; not the token's fault) |

The server refuses to start unless `AUTH0_DOMAIN`, `AUTH0_AUDIENCE` and `OWNER_SUB` are set (see `.env.example`). It checks tokens against the keys Auth0 publishes at `https://<AUTH0_DOMAIN>/.well-known/jwks.json`, so it needs to reach Auth0 over the internet.

Auth0 setup, in the Auth0 dashboard:
- **Applications → APIs:** an API with identifier `https://wisely-api` (the `AUTH0_AUDIENCE`), signing algorithm RS256, and **Allow Offline Access** turned on (needed for refresh tokens).
- **Applications → Applications:** a Single Page Application for Wisely-Next, with `http://127.0.0.1:3104` in **Allowed Callback URLs**, **Allowed Logout URLs** and **Allowed Web Origins**, and **Refresh Token Rotation** turned on.
- **OWNER_SUB** is your user's `user_id`, from **User Management → Users**.

The shape matches `WishlistData` in Wisely-Next's [`src/lib/types.ts`](https://github.com/PGalicia/Wisely-Next/blob/main/src/lib/types.ts). Money is integer cents, and `budget.value` must equal `round(amount × percent / 100)`. `PUT` replaces the budget and the whole item list in one transaction. A new database returns `{ "budget": { "amount": 0, "percent": 100, "value": 0 }, "items": [] }`.

#### Running with Docker

`compose.yaml` runs the API in a container on the host's network (`network_mode: host`, Linux only), so it still listens on the host's `127.0.0.1` and publishes no ports. It reads `.env` and restarts unless you stop it.

```sh
cp .env.example .env            # fill it in as above
docker compose up -d --build    # build and start
docker compose logs -f          # "Wisely API listening on http://127.0.0.1:5001 ..."
docker compose down             # stop
```

- The image (`Dockerfile`) uses Node 22 (at least 22.18; the build fails on older) and only the production dependencies. `--build-arg NODE_VERSION=24` picks a newer line. `.env` is never copied into the image.
- Migrations aren't in the image: run `npm run db:migrate` from a checkout, as above.
- Compose reads `.env` itself, and a `$` in a value starts a variable there. Put a value containing `$` in single quotes.
- Docker Desktop on macOS only supports host networking with it turned on in its settings; the API is meant to run this way on the Linux server.

#### Tailscale Funnel

[Tailscale Funnel](https://tailscale.com/kb/1223/funnel) makes the API reachable from the internet at `https://<machine>.<tailnet>.ts.net`, forwarding to `127.0.0.1:5001` on the host, so the server doesn't listen anywhere else.

1. On the host: `tailscale funnel --bg 5001`. It prints the public URL.
2. Put that name in `.env` as `ALLOWED_HOSTS=<machine>.<tailnet>.ts.net` (Funnel forwards it as the `Host` header), then restart the API. Without it, requests through Funnel get `421`.
3. Point the frontend at it (`VITE_API_URL=https://<machine>.<tailnet>.ts.net` in Wisely-Next), and add the frontend's origin to `CORS_ORIGIN`, and to the Auth0 application's **Allowed Callback URLs**, **Allowed Logout URLs** and **Allowed Web Origins**.

Every `/data` request still needs the owner's access token, so the public URL only gives access to the owner.

Other scripts: `npm run dev` (restarts on change), `npm test` (validation, config, host and auth tests: 401, 403, 421 and 200), `npm run typecheck`, and `npm run db:generate` (writes a migration after a change to `src/db/schema.ts`).

The `bruno/` folder is a [Bruno](https://www.usebruno.com/) collection with the requests above. Open it in Bruno, pick the `Local` environment, and set its `accessToken` secret to an owner's access token. The collection's docs explain how to copy one from Wisely-Next. Bruno keeps secrets on your machine, not in the collection files.

### How It Works:
The web app allows its users to input the items that they want to save up for. The spending money is then allocated to the items the users listed, prioritizing items with higher priority. For example, consider you have a spending money of $100 and three items with their corresponding cost: Item A($50), Item B($75), Item C($30). Item A will then be set to have priority "High", which is the highest priority, and the other two items will be set to the default priority, which is the "Medium" priority. The spending money will then prioritize allocating to Item A and once its complete it will then allocate the rest of the money to the next priority item, in this case, Item B and Item C. Since the last two items have the same priority, the app will prioritize the more expensive item.

This web app is a refresh of an old project of mine to utilize more modern frameworks/libraries. If you are interested in that you can check out this [repo](https://github.com/PGalicia/Wisely).

_Note: This is still an ongoing project and you can see some of the improvements and features I want to add [here](https://trello.com/b/fhsavuoY/budget-planner)._
