import { useId, useState, useSyncExternalStore } from 'react';
import { useProfileStore } from '../context/profileContext';
import { useSound } from '../context/soundContext';
import { musicPrefs, setMusicPrefs, subscribeMusic } from '../services/musicState';
import { onlineAvailable } from '../services/onlineAvailable';
import {
  buzzForTurn, canBuzz, setSettings, settings, songVolumeWorks, subscribeSettings,
} from '../services/settings';
import { playSound } from '../services/sound';
import { deviceStill } from '../utils/motion';
import { Button, Checkbox, Field, Select } from '../ui';
import SettingHelp from './SettingHelp';

// Everything under the gear (SettingsButton.jsx). A setting this device cannot do is
// left out rather than greyed: no Web Audio, an iPhone's fixed song volume, nothing
// to buzz, no online play.
//
// Character names and the reset (which sets them too) are the menu's only. Answers
// are matched by name, so changing them mid-game could break the round on screen.

function Group({ title, children }) {
  return (
    <section className="mb-4 border-b border-line pb-4">
      <h3 className="mb-3 font-display text-lg font-bold text-fg-strong">{title}</h3>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function Slider({ label, value, disabled = false, onChange, onRelease }) {
  return (
    <label className="block text-sm text-fg-body">
      <span className="mb-1 block">{label}</span>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={Math.round(value * 100)}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        onPointerUp={onRelease}
        onKeyUp={onRelease}
        // h-6: Chrome's default range box is 16px tall, under WCAG 2.5.8's 24px target.
        className="focus-pop h-6 w-full accent-ink disabled:opacity-40"
      />
    </label>
  );
}

export default function SettingsPanel({ inGame, onReset }) {
  const s = useSyncExternalStore(subscribeSettings, settings, settings);
  const music = useSyncExternalStore(subscribeMusic, musicPrefs, musicPrefs);
  const { muted, setMuted, supported } = useSound();
  const { nameStyle, setNameStyle } = useProfileStore();
  const [songWorks] = useState(songVolumeWorks);
  const [buzzes] = useState(canBuzz);
  const [still] = useState(deviceStill);
  const id = useId();

  const switchSound = (on) => {
    setMuted(!on);
    // After setMuted, so the engine already knows. Turning it off says nothing.
    if (on) playSound('toggle');
  };

  return (
    <>
      {(supported || songWorks) && (
        <Group title="Sound">
          {supported && setMuted && (
            <div>
              <Checkbox label="Sound" checked={!muted} onChange={(e) => switchSound(e.target.checked)} />
              {muted && songWorks && <SettingHelp indent className="mt-1">AniTune’s songs still play.</SettingHelp>}
            </div>
          )}
          {supported && (
            <>
              <Checkbox
                label="Music"
                checked={music.on}
                disabled={muted}
                onChange={(e) => setMusicPrefs({ on: e.target.checked })}
                className={muted ? 'opacity-40' : ''}
              />
              <Slider label="Music volume" value={music.volume} disabled={muted || !music.on} onChange={(volume) => setMusicPrefs({ volume })} />
              <Slider
                label="Sound effects volume"
                value={s.effects}
                disabled={muted}
                onChange={(effects) => setSettings({ effects })}
                onRelease={() => playSound('tap')}
              />
            </>
          )}
          {songWorks && <Slider label="AniTune song volume" value={s.song} onChange={(song) => setSettings({ song })} />}
        </Group>
      )}

      <Group title="Screen">
        <div>
          <Checkbox
            label="Animations"
            checked={s.animations && !still}
            disabled={still}
            onChange={(e) => setSettings({ animations: e.target.checked })}
            className={still ? 'opacity-40' : ''}
          />
          {still && <SettingHelp indent className="mt-1">This device has animations turned off.</SettingHelp>}
        </div>
        <Field label="Text size" htmlFor={`${id}text`}>
          <Select id={`${id}text`} value={s.text} onChange={(e) => setSettings({ text: e.target.value })}>
            <option value="normal">Normal</option>
            <option value="large">Large</option>
            <option value="larger">Larger</option>
          </Select>
        </Field>
        {!inGame && (
          <div>
            {/* The device's, not one player's: everyone playing on it reads one name. */}
            <Field label="Character names" htmlFor={`${id}names`}>
              <Select id={`${id}names`} value={nameStyle} onChange={(e) => setNameStyle(e.target.value)}>
                <option value="english">English way (Ash Ketchum)</option>
                <option value="japanese">Japanese way (Satoshi)</option>
              </Select>
            </Field>
            <SettingHelp className="mt-1.5">
              Changes names, and which part comes first. Online, everyone sees the names the host picked.
            </SettingHelp>
          </div>
        )}
      </Group>

      {onlineAvailable && (
        <Group title="Playing online">
          {buzzes && (
            <Checkbox
              label="Buzz on my turn"
              checked={s.buzz}
              onChange={(e) => { setSettings({ buzz: e.target.checked }); buzzForTurn(); }}
            />
          )}
          <div>
            <Checkbox label="Appear offline" checked={s.offline} onChange={(e) => setSettings({ offline: e.target.checked })} />
            <SettingHelp indent className="mt-1">
              Friends see you as offline, and you don’t see their game invites. You can still play and join them.
            </SettingHelp>
          </div>
        </Group>
      )}

      {inGame
        ? <p className="text-sm text-fg-helper">Character names are in Settings on the main menu.</p>
        : <Button variant="secondary" size="sm" fullWidth onClick={onReset}>Reset settings</Button>}
    </>
  );
}
