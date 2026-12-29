import { useMemo } from 'react';
import { HostNote } from '../../../shared/components/LobbySettings';
import MoreSettings from '../../../shared/components/MoreSettings';
import SettingsFooter from '../../../shared/components/SettingsFooter';
import ShowPicker from '../../../shared/components/ShowPicker';
import SettingHelp, { DetailToggle } from '../../../shared/components/SettingHelp';
import { showsWithCharacters } from '../../../shared/utils/showFilter';
import { Card, Field, Select } from '../../../shared/ui';
import { CAP_OPTIONS, DEFAULT_PREFS, POOL_OPTIONS, ROUNDS_OPTIONS, SHAPE_OPTIONS, WORD_CLOCK_OPTIONS, WORDS_OPTIONS } from '../prefs';
import { chainPool } from '../deal';
import { MIN_PLAYERS } from '../rules';

const SHAPE_HELP = {
  pair: {
    text: 'Two clue-givers, everyone else guesses. The pair changes each round.',
    more: 'The guesser scores, and each giver scores half.',
  },
  rivals: {
    text: 'One giver from each team, sharing one sentence. After your word, only your team may guess.',
    more: 'Don’t say too much, or the other team guesses it next.',
  },
  teams: {
    text: 'Teams take turns. Each team’s pair gives clues to their own team while the other team watches.',
    more: 'You only have to work with your partner.',
  },
};

/**
 * AniChain's Settings card, rendered by both the local setup screen and the
 * online lobby. `host` adds the lobby's "your settings apply to everyone";
 * `local` adds the word clock and spoken-or-typed words, which online has no
 * use for: there the guess window already paces the chain, and every word is
 * typed.
 *
 * One `onChange(key, value)`, because the lobby's settings object is what
 * leaves the host's device. Every option reaches the game through
 * rules.startGame (the pool too: online the first giver's device deals).
 */
export default function AniChainSettings({ values, onChange, onReset, players = [], host = false, local = false }) {
  const help = SHAPE_HELP[values.shape] ?? SHAPE_HELP.pair;
  const { sharedOnly, pool } = values;
  // Memoized: it folds every character at the table, and a lobby's card redraws
  // on every tap anybody makes.
  const onlyShows = useMemo(() => (sharedOnly && players.length > 1
    ? showsWithCharacters(players, chainPool(players, pool, [], true).map((c) => c.entry.id))
    : null), [players, sharedOnly, pool]);
  // The footer compares against what this screen can reach: in the lobby the
  // local options are not on the card, so a saved local clock or typed words
  // must not read as "changed".
  const shown = local ? values : { ...values, wordClock: DEFAULT_PREFS.wordClock, words: DEFAULT_PREFS.words };
  return (
    <Card title="Settings" action={<DetailToggle />} padding="lg" className="mb-6">
      <Field label="Teams" htmlFor="anichain-shape" className="mb-2">
        <Select id="anichain-shape" value={values.shape} onChange={(e) => onChange('shape', e.target.value)}>
          {SHAPE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label} ({MIN_PLAYERS[o.value]}+)</option>
          ))}
        </Select>
      </Field>
      <SettingHelp className="mb-5" more={help.more}>{help.text}</SettingHelp>

      {local && (
        <>
          <Field label="Words" htmlFor="anichain-words" className="mb-2">
            <Select id="anichain-words" value={values.words} onChange={(e) => onChange('words', e.target.value)}>
              {WORDS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </Select>
          </Field>
          <SettingHelp className="mb-5" more="Typed: the two givers pass the phone for every word. Guesses are still said out loud.">
            {values.words === 'typed'
              ? 'The givers type each word, and the sentence builds up on screen.'
              : 'The givers say each word out loud, and the phone counts them.'}
          </SettingHelp>
        </>
      )}

      <Field label="Rounds" htmlFor="anichain-rounds" className="mb-2">
        <Select id="anichain-rounds" value={String(values.rounds)} onChange={(e) => onChange('rounds', Number(e.target.value))}>
          {ROUNDS_OPTIONS.map((n) => <option key={n} value={String(n)}>{n} rounds</option>)}
        </Select>
      </Field>
      <SettingHelp className="mb-4" more="In team pairs a round is both teams’ turns, so it takes twice as long.">
        One character a round.
      </SettingHelp>

      {/* The table shape, typed or spoken words and the length stay up front
          (Caden, 2026-12-01: each card shows the options people change, so a
          setup screen is not seconds of scrolling); the cap, the clock, which
          shows and who can be dealt fold. */}
      <MoreSettings>
        <Field label="Longest sentence" htmlFor="anichain-cap" className="mb-2">
          <Select id="anichain-cap" value={String(values.cap)} onChange={(e) => onChange('cap', Number(e.target.value))}>
            {CAP_OPTIONS.map((n) => <option key={n} value={String(n)}>{n} words</option>)}
          </Select>
        </Field>
        <SettingHelp className="mb-5" more="A right guess after the first word scores the most. Each extra word takes off a point.">
          The longest a sentence can get before the turn is over.
        </SettingHelp>

        {local && (
          <>
            <Field label="Time for each word" htmlFor="anichain-clock" className="mb-2">
              <Select id="anichain-clock" value={String(values.wordClock)} onChange={(e) => onChange('wordClock', Number(e.target.value))}>
                {WORD_CLOCK_OPTIONS.map((o) => <option key={o.value} value={String(o.value)}>{o.label}</option>)}
              </Select>
            </Field>
            <SettingHelp className="mb-5" more="Run out of time and that word is lost. The other giver goes next.">
              {values.words === 'typed'
                ? 'How long each giver has to type a word and add it.'
                : 'How long each giver has to say a word and press Next word.'}
            </SettingHelp>
          </>
        )}

        <ShowPicker
          players={players}
          showsOff={values.showsOff}
          onChange={(v) => onChange('showsOff', v)}
          shared={{
            label: 'Shared characters only',
            checked: values.sharedOnly,
            onChange: (v) => onChange('sharedOnly', v),
            help: 'Only deal characters on every player’s list.',
            more: 'With this off, characters more of you know still come up more often.',
          }}
          onlyShows={onlyShows}
        />

        <Field label="Characters" htmlFor="anichain-pool" className="mb-2">
          <Select id="anichain-pool" value={values.pool} onChange={(e) => onChange('pool', e.target.value)}>
            {POOL_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
        </Field>
        <SettingHelp more="Supporting characters are much harder to describe. The game first looks for someone a clue-giver and a guesser both know.">
          Who the secret character can be.
        </SettingHelp>
      </MoreSettings>

      {host && (
        <HostNote />
      )}

      <SettingsFooter values={shown} defaults={DEFAULT_PREFS} onReset={onReset} />
    </Card>
  );
}
