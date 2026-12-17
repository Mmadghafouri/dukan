// Each app lints with its own ESLint and config, so ESLint runs inside the app's folder.
const eslint = (app) => (files) =>
  `pnpm --filter ${app} exec eslint --fix ${files.map((f) => JSON.stringify(f)).join(" ")}`;

export default {
  "apps/client/**/*.{ts,tsx,mts,mjs}": eslint("client"),
  "apps/server/**/*.{ts,js}": eslint("server"),
  "*": "prettier --write --ignore-unknown",
};
