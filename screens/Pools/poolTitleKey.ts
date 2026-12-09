import { PoolEnum } from '@app/AppState';

/** The catalog key naming a pool. */
export const poolTitleKey = (pool: PoolEnum): string =>
  `pools.${pool.toLowerCase()}-title`;
