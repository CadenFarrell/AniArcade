import { HostNote } from '../../../shared/components/LobbySettings';
import MoreSettings from '../../../shared/components/MoreSettings';
import SettingsFooter from '../../../shared/components/SettingsFooter';
import ShowPicker, { SharedSwitch } from '../../../shared/components/ShowPicker';
import { showsWithCharacters } from '../../../shared/utils/showFilter';
import { getAxis } from '../axes';
import { eligibleItems } from '../utils/deck';
import SettingHelp, { DetailToggle } from '../../../shared/components/SettingHelp';
import MatchLengthSetting from '../../../shared/components/MatchLengthSetting';
import { Card, Checkbox, Field, Select } from '../../../shared/ui';
import { SETTING_HELP, sharedOnlyHelp } from '../help';
import { DEFAULT_PREFS, PACES } from '../prefs';
import { DEFAULT_MATCH_ROUNDS } from '../rules';

/**
 * AniRank's Settings card, rendered by both AniRankSetup and the online
 * lobby. AniTagSettings and AniTuneSettings are the precedent: two hand-kept
 * copies of one card drift an edit at a time, invisibly until somebody plays the
 * other half.
 *
 * Only the CARD is shared. The format card and the axis state around it are
 * not, and that is deliberate rather than unfinished: local play offers three
 * formats and the lobby two (see the lobby's note on `comparing`), and the
 * blind flag is reset by an axis change on both screens, so the state has to
 * live with the axis it is coupled to.
 *
 * `tiering` hides blind and scoring rather than greying them: a tier list has
 * no deal to make blind and no answer key to score against, and a
 * visible-but-inert checkbox is worse than one that is not there. The lobby
 * never passes it — it renders this card only for a round.
 *
 * `remembered` is what the footer compares against the defaults — the id-shaped
 * prefs, never the axis spec, for resolveSavedAxis' reason.
 */
// The shows the shared deck can still deal, for the picker's list: a show card's
// id is its show key already, a character card's is the folded name.
function sharedDeckShows(players, axis) {
  const ids = eligibleItems(players, { axis, sharedOnly: true }).map((c) => c.id);
  return getAxis(axis).items === 'characters' ? showsWithCharacters(players, ids) : ids;
}

export default function AniRankSettings({
  values, onChange, noun, tiering = false, remembered, onReset, hostNote = false, players = [], axis = null,
  // The "Any popular show" pool: no lists in play, so no show pick and no
  // shared switch.
  popular = false,
  // One device only: whether a blind round passes per card or per board.
  local = false, playerCount = 1,
}) {
  const { sharedOnly, blind, scoring, rounds, pace } = values;
  // Both halves depend on the pool AND the format, so they are resolved together
  // rather than branched twice at the call site. See help.js.
  const sharedHelp = sharedOnlyHelp({ noun, tiering });
  const shared = {
    label: `Shared ${noun} only`,
    checked: sharedOnly,
    onChange: (v) => onChange('sharedOnly', v),
    help: sharedHelp.short,
    more: sharedHelp.more,
  };

  return (
    <Card title="Settings" action={<DetailToggle />} padding="lg" className="mb-6">
      {/* A tier list ignores the show pick (it takes every eligible card), so
          there the switch stands alone, and is the whole card. */}
      {tiering && <SharedSwitch shared={shared} className="mb-1" />}

      {!tiering && (
        <MatchLengthSetting id="anirank-rounds" value={rounds} defaultRounds={DEFAULT_MATCH_ROUNDS} roundIs="A round is ten cards for everyone to rank." onChange={onChange} />
      )}

      {!tiering && (
        <>
          <Checkbox
            label="Blind ranking"
            checked={blind}
            onChange={(e) => onChange('blind', e.target.checked)}
            className="mb-2"
          />
          <SettingHelp indent className="mb-4" more={SETTING_HELP.blind.more}>
            {SETTING_HELP.blind.short}
          </SettingHelp>

          {local && blind && playerCount > 1 && (
            <>
              <Field label="Passing the device" htmlFor="anirank-pace" className="mb-2 ml-10">
                <Select id="anirank-pace" value={pace} blurbs={PACES} onChange={(e) => onChange('pace', e.target.value)}>
                  {PACES.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </Select>
              </Field>
              <SettingHelp indent className="mb-4" forPick>{PACES.find((o) => o.id === pace)?.blurb}</SettingHelp>
            </>
          )}

          <Checkbox
            label="Keep score"
            checked={scoring}
            onChange={(e) => onChange('scoring', e.target.checked)}
            className="mb-2"
          />
          <SettingHelp indent className="mb-4" more={SETTING_HELP.scoring.more}>
            {SETTING_HELP.scoring.short}
          </SettingHelp>

          {/* A round draws the pick and the shared switch as one Shows block,
              folded (Caden, 2026-12-01: each card shows the options people
              change — the length, blind and scoring). The setup screen's own
              banner says when the shared deck runs short. */}
          {!popular && (
            <MoreSettings>
              <ShowPicker
                players={players}
                showsOff={values.showsOff}
                onChange={(v) => onChange('showsOff', v)}
                shared={shared}
                onlyShows={sharedOnly && axis && players.length > 1 ? sharedDeckShows(players, axis) : null}
                className=""
              />
            </MoreSettings>
          )}
        </>
      )}

      {hostNote && (
        <HostNote />
      )}

      <SettingsFooter values={remembered} defaults={DEFAULT_PREFS} onReset={onReset} />
    </Card>
  );
}
