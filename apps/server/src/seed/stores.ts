import { Store } from "../modules/stores/store.model.js";

/** Creates the built-in Dukan store once. Safe to run twice. */
export async function seedPlatformStore() {
  if (!(await Store.exists({ isPlatform: true }))) {
    await Store.create({ name: "Dukan", isPlatform: true });
  }
}
