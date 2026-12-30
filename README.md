# Wisely

### Description:
A web application that takes your “spending money” and allocate it to the items you want to use the money on. This particular repo is for the BE side of the project. You can check the FE code [here](https://github.com/PGalicia/Wisely-Next).

[Check it out](https://wisely-next.vercel.app/demo)

### Running the API:
Requires Node.js 22.18 or later (it runs the TypeScript directly) and the `wisely` Postgres database.

```sh
cp .env.example .env   # fill in the passwords for wisely_app and wisely_admin
npm install
npm run db:migrate     # creates the tables as wisely_admin and grants wisely_app read/write
npm start              # http://127.0.0.1:5000
```

There is no authentication yet, so the server only listens on `127.0.0.1` and rejects requests whose `Host` header is not `localhost` or `127.0.0.1`.

| Request | Body | Response |
| --- | --- | --- |
| `GET /data` | none | `200` with the `WishlistData` (`{ budget, items }`) |
| `PUT /data` | `WishlistData` as `application/json` | `200` with the saved data, or `400` with `{ error, issues: [{ path, message }] }` |

The shape matches `WishlistData` in Wisely-Next's [`src/lib/types.ts`](https://github.com/PGalicia/Wisely-Next/blob/main/src/lib/types.ts). Money is integer cents, and `budget.value` must equal `round(amount × percent / 100)`. `PUT` replaces the budget and the whole item list in one transaction. A new database returns `{ "budget": { "amount": 0, "percent": 100, "value": 0 }, "items": [] }`.

Other scripts: `npm run dev` (restarts on change), `npm test` (validation tests), `npm run typecheck`, and `npm run db:generate` (writes a migration after a change to `src/db/schema.ts`).

The `bruno/` folder is a [Bruno](https://www.usebruno.com/) collection with the requests above. Open it in Bruno and pick the `Local` environment.

### How It Works:
The web app allows its users to input the items that they want to save up for. The spending money is then allocated to the items the users listed, prioritizing items with higher priority. For example, consider you have a spending money of $100 and three items with their corresponding cost: Item A($50), Item B($75), Item C($30). Item A will then be set to have priority "High", which is the highest priority, and the other two items will be set to the default priority, which is the "Medium" priority. The spending money will then prioritize allocating to Item A and once its complete it will then allocate the rest of the money to the next priority item, in this case, Item B and Item C. Since the last two items have the same priority, the app will prioritize the more expensive item.

This web app is a refresh of an old project of mine to utilize more modern frameworks/libraries. If you are interested in that you can check out this [repo](https://github.com/PGalicia/Wisely).

_Note: This is still an ongoing project and you can see some of the improvements and features I want to add [here](https://trello.com/b/fhsavuoY/budget-planner)._
