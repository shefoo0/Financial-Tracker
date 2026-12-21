// No store on the web build (used for the walkthrough tests): Pro can't be bought here.
import type { ProStore } from './purchases';

export const store: ProStore = {
  connect: async () => false,
  products: async () => [],
  owned: async () => null,
  buy: async () => {},
  restore: async () => null,
  listen: () => () => {},
  disconnect: async () => {},
};
