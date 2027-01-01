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
import Sheet, { SheetCard } from './Sheet';

// Everything under the gear (SettingsButton.jsx). A setting this device cannot do is
// left out rather than greyed: no Web Audio, an iPhone's fixed song volume, nothing
// to buzz, no online play.
//
// Character names and the reset (which sets them too) are the menu's only. Answers
// are matched by name, so changing them mid-game could break the round on screen.

// Words beside their control: stacked, these were most of a phone's scrolling.
const ROW = 'grid grid-cols-2 items-center gap-3';

function Group({ title, children }) {
  return <SheetCard title={title}><div className="space-y-2.5 px-3 py-2.5">{children}</div></SheetCard>;
}

function Slider({ label, value, disabled = false, onChange, onRelease }) {
  return (
    <label className={`${ROW} text-sm text-fg-body`}>
      <span>{label}</span>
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

export default function SettingsPanel({ inGame, onReset, onClose }) {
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
    <Sheet
      title="Settings"
      aside="On this device"
      label="Your settings"
      onClose={onClose}
      footer={(
        <div className="flex gap-3">
          {!inGame && <Button variant="secondary" size="lg" onClick={onReset}>Reset settings</Button>}
          <Button variant="primary" size="lg" onClick={onClose} className="flex-1">Done</Button>
        </div>
      )}
    >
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
        <Field label="Text size" htmlFor={`${id}text`} className={ROW}>
          <Select id={`${id}text`} value={s.text} onChange={(e) => setSettings({ text: e.target.value })}>
            <option value="normal">Normal</option>
            <option value="large">Large</option>
            <option value="larger">Larger</option>
          </Select>
        </Field>
        {!inGame && (
          <div>
            {/* The device's, not one player's: everyone playing on it reads one name. */}
            <Field label="Character names" htmlFor={`${id}names`} className={ROW}>
              <Select id={`${id}names`} value={nameStyle} onChange={(e) => setNameStyle(e.target.value)}>
                <option value="english">English</option>
                <option value="japanese">Japanese</option>
              </Select>
            </Field>
            <SettingHelp className="mt-1.5">
              Ash or Satoshi. Online, the host picks.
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
              Friends can’t see you’re on or invite you.
            </SettingHelp>
          </div>
        </Group>
      )}

      {inGame && <p className="text-sm text-fg-helper">Character names are in Settings on the main menu.</p>}
    </Sheet>
  );
}
