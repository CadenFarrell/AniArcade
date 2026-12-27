import RoundHeader from '../../../shared/components/RoundHeader';
import ResultImpact from '../../../shared/components/ResultImpact';
import { Backdrop, Screen } from '../../../shared/ui';
import TeamScores from './TeamScores';

/**
 * What every AniAct turn screen sits in, on any device: the two teams, the
 * turn's heading with its tab, and an optional clock inside the header.
 * `compact` drops the teams' faces, wherever a phone would
 * otherwise scroll: every screen but the wait for the actor's pick.
 * `impact` lands a right/wrong (ResultImpact) once per `impactKey`.
 *
 * The headings are what the bots and tests read: "<name> Acts", "Pick What to
 * Act", "<name> Is Choosing", "Ready to Act", "Act It Out!", "Name It!",
 * "<name> Is Acting", "They Got It!", "Time’s Up", "Turn Skipped", "Turn Void".
 */
export default function TurnFrame({
  game, players, youId = null, departedIds = [], title, hint, clock = null, compact = false, impact = null, impactKey = null, children,
}) {
  return (
    <>
      <Backdrop />
      <ResultImpact result={impact} eventKey={impact ? impactKey : null} />
      <Screen width="md">
        <TeamScores game={game} players={players} youId={youId} departedIds={departedIds} compact={compact || game.phase === 'acting'} />
        <RoundHeader title={title} tag={`Turn ${game.turn + 1}/${game.turns}`} hint={hint}>
          {clock}
        </RoundHeader>
        {children}
      </Screen>
    </>
  );
}
