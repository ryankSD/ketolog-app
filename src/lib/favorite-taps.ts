/** review: open it ready to adjust. log: save it as it is, at the current time. */
export type FavoriteTap = 'review' | 'log';

/** What tapping a favorite does, for each place favorites are listed. */
export interface FavoriteTaps {
  bar: FavoriteTap;
  menu: FavoriteTap;
}

export const DEFAULT_FAVORITE_TAPS: FavoriteTaps = {
  bar: 'review',
  menu: 'review',
};

/** Reads stored or backed-up settings. Anything missing means review first. */
export function readFavoriteTaps(value: unknown): FavoriteTaps {
  const saved = (value ?? {}) as Partial<FavoriteTaps>;
  return {
    bar: saved.bar === 'log' ? 'log' : 'review',
    menu: saved.menu === 'log' ? 'log' : 'review',
  };
}
