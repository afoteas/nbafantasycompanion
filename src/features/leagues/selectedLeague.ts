import { kvGet, kvSet } from '../../storage/kv'

const KEY = 'selectedLeague'

export const rememberLeague = (leagueKey: string) => kvSet(KEY, leagueKey)
export const recallLeague = () => kvGet(KEY)
