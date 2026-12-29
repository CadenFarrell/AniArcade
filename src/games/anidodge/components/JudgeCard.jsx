import { Card, Field, Select } from '../../../shared/ui';
import SettingHelp from '../../../shared/components/SettingHelp';
import { RANDOM_JUDGE } from '../deal';

/**
 * Who judges: any seated player, or Random. A card of its own under the
 * players rather than a setting, because it is a choice about tonight's
 * table (prefs.js says why it is not remembered). Online only the host
 * chooses; everyone else reads it. When judging goes round the table (`turns`)
 * the pick is only who starts.
 */
export default function JudgeCard({ players, value, onChange, turns = false, disabled = false }) {
  const pick = players.some((p) => p.id === value) ? value : RANDOM_JUDGE;
  return (
    <Card title="Judge" padding="lg" className="mb-6">
      <Field label={turns ? 'Who judges first' : 'Who judges'} htmlFor="anidodge-judge" className="mb-2">
        <Select id="anidodge-judge" value={pick} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
          <option value={RANDOM_JUDGE}>Random</option>
          {players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
      </Field>
      <SettingHelp more={turns ? 'The judge tries to guess what everyone else will say.' : 'The judge can’t win or lose. They try to guess what everyone else will say.'}>
        {turns ? 'Then judging goes round the table in order.' : 'One player judges the whole game. Everyone else dodges.'}
      </SettingHelp>
    </Card>
  );
}
