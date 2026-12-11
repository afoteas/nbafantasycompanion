/**
 * Yahoo's `format=json` output mirrors its XML: collections are objects keyed "0", "1", … plus "count",
 * and a resource is an array of single-key objects (sometimes nested arrays) that must be merged.
 */
export type Obj = Record<string, unknown>

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

export function resource(value: unknown): Obj {
  if (Array.isArray(value)) {
    const merged: Obj = {}
    for (const part of value) Object.assign(merged, resource(part))
    return merged
  }
  return isObj(value) ? value : {}
}

export function collectionItems(collection: unknown, key: string): Obj[] {
  if (!isObj(collection)) return []
  return Object.keys(collection)
    .filter((k) => /^\d+$/.test(k))
    .sort((a, b) => Number(a) - Number(b))
    .map((k) => {
      const entry = collection[k]
      return isObj(entry) && key in entry ? resource(entry[key]) : null
    })
    .filter((item): item is Obj => item !== null)
}

export function fantasyContent(json: unknown): Obj {
  return isObj(json) && isObj(json.fantasy_content) ? json.fantasy_content : {}
}

/** Walks users → games and returns every game resource (each carrying its nested collections). */
export function userGames(json: unknown): Obj[] {
  return collectionItems(fantasyContent(json).users, 'user').flatMap((user) =>
    collectionItems(user.games, 'game'),
  )
}
