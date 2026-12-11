import { describe, expect, it } from 'vitest'
import { parseLeagues } from './leagues'

// Shaped like Yahoo's `format=json` output (collections keyed "0".."n" + count, resources as arrays of objects).
const leaguesJson = {
  fantasy_content: {
    users: {
      '0': {
        user: [
          { guid: 'G' },
          {
            games: {
              '0': {
                game: [
                  { game_key: '428', season: '2024', code: 'nba' },
                  {
                    leagues: {
                      '0': { league: [{ league_key: '428.l.1', name: 'Old Finished', season: '2024', scoring_type: 'head', num_teams: 10, is_finished: 1 }] },
                      count: 1,
                    },
                  },
                ],
              },
              '1': {
                game: [
                  { game_key: '466', season: '2025', code: 'nba' },
                  {
                    leagues: {
                      '0': { league: [{ league_key: '466.l.2', name: 'Roto Pals', season: '2025', scoring_type: 'roto', num_teams: '14', current_week: '14', logo_url: '' }] },
                      '1': { league: [{ league_key: '466.l.3', name: 'Categories', season: '2025', scoring_type: 'head', num_teams: 12, current_week: 14, url: 'https://basketball.fantasysports.yahoo.com/nba/3' }] },
                      '2': { league: [{ name: 'Broken: no key' }] },
                      count: 3,
                    },
                  },
                ],
              },
              count: 2,
            },
          },
        ],
      },
      count: 1,
    },
  },
}

const teamsJson = {
  fantasy_content: {
    users: {
      '0': {
        user: [
          { guid: 'G' },
          {
            games: {
              '0': {
                game: [
                  { game_key: '466' },
                  {
                    teams: {
                      '0': {
                        team: [
                          [
                            { team_key: '466.l.3.t.5', team_id: '5', name: 'Dunkers' },
                            { team_logos: [{ team_logo: { size: 'large', url: 'https://img/logo.png' } }] },
                          ],
                          { team_standings: {} },
                        ],
                      },
                      count: 1,
                    },
                  },
                ],
              },
              count: 1,
            },
          },
        ],
      },
    },
  },
}

describe('parseLeagues', () => {
  it('flattens leagues, coerces values and orders current season / unfinished first', () => {
    const leagues = parseLeagues(leaguesJson)

    expect(leagues.map((l) => l.key)).toEqual(['466.l.3', '466.l.2', '428.l.1'])
    expect(leagues[1]).toMatchObject({ numTeams: 14, currentWeek: 14, scoringType: 'roto', logoUrl: undefined })
    expect(leagues[2]).toMatchObject({ isFinished: true, season: '2024' })
  })

  it('attaches the user team by league key, including its logo', () => {
    const leagues = parseLeagues(leaguesJson, teamsJson)
    expect(leagues.find((l) => l.key === '466.l.3')?.myTeam).toEqual({
      key: '466.l.3.t.5',
      name: 'Dunkers',
      logoUrl: 'https://img/logo.png',
    })
    expect(leagues.find((l) => l.key === '466.l.2')?.myTeam).toBeUndefined()
  })

  it.each([[null], [{}], [{ fantasy_content: { users: [] } }]])('returns no leagues for %j', (json) => {
    expect(parseLeagues(json)).toEqual([])
  })
})
