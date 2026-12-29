import { readNameStyle } from '../services/nameStyle';
import { inNameStyle } from '../utils/dubNames';
import '../utils/dubNameTable';
import { useContext, useState, useMemo, useEffect, useRef } from 'react';
import { ProfileContext } from '../context/profileContext';
import { buildImportedAnime } from '../services/importGroups';
import { fetchListEntries, LIST_SITES, malProxyEnabled, siteLabel } from '../services/listSources';
import { requestPersistentStorage } from '../services/storage';
import { groupIntoFranchises } from '../utils/franchise';
import {
  friendlyImportError, kitsuSlugFrom, listSourceOf, sameListAccount, startListOver,
} from '../utils/listImport';
import {
  applyImportedAnime,
  holdImportOpen,
  importSettingsOf,
  listStatuses,
  stampRefresh,
} from '../utils/listRefresh';
import { profileIdFromName } from '../utils/profileStats';
import { classifyImportGroups } from '../utils/profileMerge';
import { Badge, Button, Card, Checkbox, Icon, Input, Label, Modal } from '../ui';
import NumberInput from '../ui/NumberInput';

const MAL_EXPORT_URL = 'https://myanimelist.net/panel.php?go=export';

// What the box under the site picker asks for, per site.
const USERNAME_COPY = {
  anilist: { label: 'AniList username', placeholder: 'e.g. YourAniListName' },
  mal: { label: 'MyAnimeList username', placeholder: 'e.g. YourMALName' },
  kitsu: { label: 'Kitsu username or profile link', placeholder: 'e.g. kitsu.app/users/yourname' },
};

// One import screen for every site. Whichever site a list comes from, it is
// turned into AniList ids and looked up on AniList (see
// shared/utils/listImport.js), so everything after the fetch — the franchise
// grouping, the checklist, the character import, the merge — is the same code
// the AniList-only screen always ran, and a profile built from MyAnimeList is
// indistinguishable from one built from AniList.
//
// `profile={null}` makes a NEW profile out of the import, named after the
// account it came from — creating a profile and importing into it used to be
// two dialogs, a name box then this, and the name a player typed had nothing to
// do with the username they typed a moment later. The name stays editable, and
// a name that folds onto a profile already saved here imports INTO that one
// (the near-miss ProfilePicker exists to catch), so this can never mint a
// second "Sam". Nothing is created until Done: cancelling a first import leaves
// no empty profile behind. The caller saves what onImported hands it.
export default function ListImport({ profile, onClose, onImported }) {
  const [step, setStep] = useState('username'); // username | choose | loading-list | list | importing | done | error
  const creating = !profile;
  // Soft, not useProfileStore: this dialog is also mounted alone in its tests,
  // and only the creating path needs the saved profiles.
  const savedProfiles = useContext(ProfileContext)?.profiles ?? {};
  // Where this profile imported from last time. Prefilled so a re-import is one
  // tap. Re-importing is the common case, not the rare one, and nobody wants to
  // retype their username to do it.
  const source = listSourceOf(profile);
  const [site, setSite] = useState(source.site);
  const [username, setUsername] = useState(source.username);
  const [file, setFile] = useState(null);
  // MAL takes a username only through the proxy (MAL's own API sends no CORS
  // headers). Without the proxy, or after it failed, MAL asks for its export
  // file instead — the same file the 'file' site reads.
  const [malByFile, setMalByFile] = useState(!malProxyEnabled());
  const usesFile = site === 'file' || (site === 'mal' && malByFile);

  // The new profile's name: the account's own name until the player edits it.
  // A file has no account name, so there it starts empty and is required.
  const [nameInput, setNameInput] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const accountName = usesFile ? '' : (site === 'kitsu' ? kitsuSlugFrom(username) : username).trim();
  const newName = (nameTouched ? nameInput : accountName).trim();
  const newId = profileIdFromName(newName);
  const existing = creating && newName ? savedProfiles[newId] ?? null : null;
  // Whatever the import merges into: the profile passed in, the saved one the
  // typed name folds onto, or a fresh draft.
  const base = useMemo(
    () => profile ?? existing ?? { id: newId, name: newName, animeList: [] },
    [profile, existing, newId, newName]
  );
  // An import merges, and it used to merge ANY account into the open profile
  // without a word: typing a second username mixed two people's shows, saved the
  // second account as the one to refresh from, and left deleting shows one by
  // one as the way back. So an account that is not the profile's own asks first
  // (the 'choose' step). Read off `base`, because a new profile whose name folds
  // onto a saved one merges just the same.
  const baseSource = listSourceOf(base);
  const hasShows = base.animeList.length > 0;
  const sameAccount = !usesFile && sameListAccount(base, { site, username });
  const [replacing, setReplacing] = useState(false);
  const target = useMemo(() => (replacing ? startListOver(base) : base), [replacing, base]);
  // Adding somebody else's shows is a one-off: the profile goes on refreshing
  // from its own account, with its own filters.
  const keepsAccount = hasShows && !sameAccount && Boolean(baseSource.username);
  // Remembered from the last successful import, so a one-tap refresh applies the
  // same filters the existing list was built with rather than silently reverting
  // to the defaults and pulling in characters the user had filtered out.
  // importSettingsOf holds the defaults, shared with the background refresh
  // (utils/listRefresh.js) so the two read a profile's filters the same way.
  const savedSettings = importSettingsOf(base);
  const [includeCurrent, setIncludeCurrent] = useState(savedSettings.includeCurrent);
  const [showOptions, setShowOptions] = useState(false);
  const [minSupportingFavourites, setMinSupportingFavourites] = useState(
    savedSettings.minSupportingFavourites
  );
  const [mainOnly, setMainOnly] = useState(savedSettings.mainOnly);

  // One row per show, not per season: each option is a franchise group
  // { key, title, coverImageUrl, memberIds, members }. `selected` holds keys.
  const [animeOptions, setAnimeOptions] = useState([]);
  const [selected, setSelected] = useState(new Set());
  const [search, setSearch] = useState('');
  const [hideImported, setHideImported] = useState(false);
  // Shows on the other site's list that AniList has no entry for. Counted, and
  // said out loud, because a list that silently comes back shorter than the one
  // on the site reads as a broken import.
  const [unmatched, setUnmatched] = useState(0);

  // What a re-import would actually buy: which groups are new, which gained a
  // season, and which are already paid for. Memoized because it is O(groups ×
  // animeList) with a regex in the inner loop — fine once per fetch, wasteful
  // on every keystroke in the filter box.
  const { byKey: importStates, counts, suggested } = useMemo(
    () => classifyImportGroups(target, animeOptions),
    [target, animeOptions]
  );
  // A first-ever import has nothing to compare against, so the whole feature
  // stays invisible: no summary, no badges, no toggle, everything preselected —
  // exactly the screen that shipped before this existed.
  //
  // `stale` counts here too, and forgetting it is a live trap: a profile
  // imported before character `favourites` existed classifies EVERY show stale
  // and none known, which would read as a first import and hide the summary on
  // the one profile that most needs it explained.
  const isFirstImport = counts.known === 0 && counts.stale === 0;

  // Only offer the skip-the-checklist button while the picker and the field
  // still name the account this profile was built from — typing someone else's
  // name is not a refresh, and should land on the checklist like any first
  // import. A file has no "same account" to compare, so it never refreshes.
  const canRefresh = !usesFile
    && sameListAccount(profile, { site, username });

  const ready = (usesFile ? Boolean(file) : Boolean(username.trim())) && (!creating || Boolean(newName));

  const [progress, setProgress] = useState({ index: 0, total: 0 });
  const [abortController, setAbortController] = useState(null);
  const [mergedProfile, setMergedProfile] = useState(null);
  const [stats, setStats] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  // Set when MAL's proxy could not be reached, so the error step can offer the
  // file instead of only "Try Again" against a server that is down.
  const [offerFile, setOfferFile] = useState(false);

  // The list fetch's own cancel. A MAL or Kitsu list is the site's fetch plus
  // AniList lookups for every show, so it can take a while on a big list, and
  // waiting it out was the only way back.
  const listFetchRef = useRef(null);
  // Closing the dialog mid-fetch stops it too, rather than leaving it spending
  // AniList's allowance on a list nobody is waiting for.
  useEffect(() => () => listFetchRef.current?.abort(), []);
  // While this is open the hub's background refresh keeps its hands off every
  // profile: this dialog saves what it merged into the profile as it was when
  // its import started, which would undo a background write landing between.
  useEffect(() => holdImportOpen(), []);

  // `auto` is the one-tap refresh path: fetch the list and go straight into
  // importing whatever is new, without stopping at the checklist.
  // `mode` is what the 'choose' step answered: 'add' or 'replace'.
  const fetchList = async ({ auto = false, mode = null } = {}) => {
    if (!ready) return;
    if (!mode && hasShows && !sameAccount) {
      setStep('choose');
      return;
    }
    // Handed on rather than read back from state, which this closure would
    // still see as it was before the tap.
    const replace = mode === 'replace';
    setReplacing(replace);
    const controller = new AbortController();
    listFetchRef.current = controller;
    setStep('loading-list');
    setOfferFile(false);
    try {
      const statusIn = listStatuses(includeCurrent);
      const { entries: list, unmatched: missing } = await fetchListEntries(
        usesFile ? 'file' : site,
        usesFile ? file : username.trim(),
        { statusIn, signal: controller.signal },
      );
      listFetchRef.current = null;
      setUnmatched(missing);
      if (list.length === 0) {
        setErrorMessage(missing > 0
          ? `None of the ${missing} shows on that list could be found on AniList.`
          : 'That list has no anime that matches the options you picked.');
        setStep('error');
        return;
      }
      const groups = groupIntoFranchises(list);
      // Preselect only what costs something: shows not in the profile, plus
      // franchises that gained a season. Selecting all 200 shows to discover
      // three new ones fetches every cast the cast pack and this device's cache
      // do not already hold, against AniList's 30 requests a minute. Select All
      // is still one tap away.
      const { suggested: toImport } = classifyImportGroups(replace ? startListOver(base) : base, groups);
      setAnimeOptions(groups);
      setSelected(toImport);
      // Default the toggle on only when there is something left to look at —
      // hiding every row would leave an empty list.
      setHideImported(toImport.size > 0 && toImport.size < groups.length);

      if (auto && toImport.size > 0) {
        runImport(groups.filter((g) => toImport.has(g.key)), replace);
        return;
      }
      // Nothing new on the auto path lands here too: the checklist's up-to-date
      // card explains why, and keeps Select All reachable.
      setStep('list');
    } catch (err) {
      listFetchRef.current = null;
      if (err.name === 'AbortError') {
        setStep('username');
        return;
      }
      setErrorMessage(err.message);
      setOfferFile(site === 'mal' && !usesFile && Boolean(err.network));
      setStep('error');
    }
  };

  const pickSite = (id) => {
    setSite(id);
    // The saved username belongs to the saved site only — carrying an AniList
    // name into the Kitsu box would fetch a stranger's list.
    setUsername(id === source.site ? source.username : '');
  };

  const toggleSelected = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const filteredOptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return animeOptions;
    // Match the shown title or any season's title, so typing "Season 2" still
    // finds the group it was folded into.
    return animeOptions.filter((g) =>
      g.title.toLowerCase().includes(q) ||
      g.members.some((m) => m.title.toLowerCase().includes(q))
    );
  }, [animeOptions, search]);

  const visibleOptions = useMemo(
    () => (hideImported
      ? filteredOptions.filter((g) => importStates.get(g.key) !== 'known')
      : filteredOptions),
    [filteredOptions, hideImported, importStates]
  );

  const startImport = () => runImport(animeOptions.filter((g) => selected.has(g.key)), replacing);

  async function runImport(selectedGroups, replace) {
    if (selectedGroups.length === 0) return;

    // The progress bar counts finished franchises (see buildImportedAnime) — the
    // rows the player ticked, which is what "N of M shows" says. It counted
    // seasons once, so a list of 40 shows read "112 of 140 shows".
    const total = selectedGroups.length;

    const controller = new AbortController();
    setAbortController(controller);
    setStep('importing');
    setProgress({ index: 0, total });

    let importedAnimeList;
    let memberIds;
    try {
      ({ importedAnimeList, memberIds } = await buildImportedAnime(selectedGroups, {
        signal: controller.signal,
        minSupportingFavourites,
        mainOnly,
        onProgress: (resolved) => setProgress({ index: resolved, total }),
      }));
    } catch (err) {
      if (err.name === 'AbortError') {
        // Cancelled — discard partial results, return to the checklist.
        setStep('list');
        setAbortController(null);
        return;
      }
      setErrorMessage(err.message);
      setStep('error');
      setAbortController(null);
      return;
    }

    // All three — the source, the coverage (`anilistImportedIds`, AniList ids
    // whichever site the list came from; applyImportedAnime says why it is
    // recorded) and the settings — are remembered only on a successful import,
    // so a typo'd username never sticks, and a cancelled run never claims
    // coverage it doesn't have.
    const {
      profile: merged, addedAnime, addedChars, updatedChars,
    } = applyImportedAnime(replace ? startListOver(base) : base, importedAnimeList, memberIds, keepsAccount && !replace ? {} : {
      // Which site and account the list came from, so the next import opens on
      // it. A file records its site and no username: there is nothing to
      // refresh from. `anilistUsername` is still written for AniList, because
      // every profile before listSource carries it and listSourceOf reads it.
      // A pasted Kitsu profile link is stored as its slug: the link works for a
      // refresh either way, but the slug is what the box should show next time.
      listSource: usesFile
        ? { site: site === 'mal' ? 'mal' : 'file' }
        : { site, username: site === 'kitsu' ? kitsuSlugFrom(username) : username.trim() },
      ...(site === 'anilist' && !usesFile ? { anilistUsername: username.trim() } : {}),
      anilistImportSettings: { includeCurrent, mainOnly, minSupportingFavourites },
    });
    setMergedProfile(merged);
    setStats({ addedAnime, addedChars, updatedChars, unmatched });
    setStep('done');
    setAbortController(null);
  }

  const finishImport = () => {
    // From inside the click: Firefox asks before keeping a site's data, and
    // only from a gesture. An import is the thing most worth keeping.
    requestPersistentStorage();
    // The list was just read, so the hub's background refresh need not read it
    // again for another six hours. Not when it was somebody else's list: the
    // profile's own account has not been read.
    if (replacing || !keepsAccount) stampRefresh(mergedProfile.id, Date.now());
    // As this device reads names, since a setup screen seats what it is handed.
    onImported(inNameStyle(mergedProfile, readNameStyle()), stats);
  };

  const cancelImport = () => {
    abortController?.abort();
  };

  const cancelListFetch = () => {
    listFetchRef.current?.abort();
  };

  const pct = `${(progress.index / Math.max(progress.total, 1)) * 100}%`;

  return (
    // The import is cancellable but not dismissable mid-flight — closing the
    // dialog would strand the in-progress fetch, so lock it during 'importing'.
    <Modal onClose={onClose} dismissible={step !== 'importing'}>
      <div className="mb-6 flex items-center justify-between">
        <h2 className="font-display text-2xl font-extrabold text-fg-strong">
          {profile?.animeList?.length ? 'Update your anime list' : 'Add your anime list'}
        </h2>
        {step !== 'importing' && (
          <button
            onClick={onClose}
            aria-label="Close"
            className="focus-pop -mr-2 grid h-11 w-11 place-items-center rounded-pop-sm text-xl font-black text-fg-icon hover:text-fg-strong"
          >
            ✕
          </button>
        )}
      </div>

      {(step === 'username' || step === 'loading-list') && (
        <div>
          {/* A <p>, not Field.jsx's Label: that renders a <label>, and a group of
              buttons is not a control one can point at (AxisPicker's SectionLabel). */}
          <p
            id="list-site-label"
            className="mb-1.5 font-display text-xs font-extrabold text-fg-helper"
          >
            Where is your list?
          </p>
          {/* Columns sized by their labels, not equal shares: "MyAnimeList" is wider
              than a quarter of the dialog (or half a small phone) and ran out of its box. */}
          <div
            className="mb-4 grid grid-cols-[auto_auto] gap-2 sm:grid-cols-[repeat(4,auto)]"
            role="group"
            aria-labelledby="list-site-label"
          >
            {LIST_SITES.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={site === s.id}
                disabled={step === 'loading-list'}
                onClick={() => pickSite(s.id)}
                className={`focus-pop rounded-pop-sm border-2 px-3 py-2.5 text-center font-display
                  text-base font-extrabold transition-colors disabled:opacity-40
                  ${site === s.id
                    ? 'border-pop-purple bg-pop-purple/20 text-fg-strong'
                    : 'border-line bg-surface-2/40 text-fg-helper hover:border-line-loud'}`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {usesFile ? (
            <div className="mb-4">
              <Label htmlFor="list-file">
                {site === 'mal' ? 'Your MyAnimeList export' : 'Your exported list'}
              </Label>
              <Input
                id="list-file"
                type="file"
                accept=".xml,.gz,application/xml,text/xml,application/gzip"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                disabled={step === 'loading-list'}
                className="mb-2 file:mr-3 file:rounded-pop-sm file:border-0 file:bg-pop-purple
                  file:px-3 file:py-1 file:font-display file:font-extrabold file:text-paper"
              />
              {/* Where the file comes from, because "upload your export" is
                  useless to someone who has never seen the export page. */}
              <p className="text-sm text-fg-helper">
                On MyAnimeList, open{' '}
                <a
                  href={MAL_EXPORT_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="focus-pop rounded-sm text-pop-purple underline hover:text-fg-strong"
                >
                  Export My List
                </a>
                , export your anime list and choose the downloaded file here (.xml.gz is fine).
                {site === 'file' && ' Kitsu, Simkl and most other trackers can export the same MyAnimeList format.'}
              </p>
              {site === 'mal' && malProxyEnabled() && (
                <button
                  type="button"
                  onClick={() => setMalByFile(false)}
                  className="focus-pop mt-2 rounded-pop-sm text-sm text-fg-subtle hover:text-fg-strong"
                >
                  or use my username instead
                </button>
              )}
            </div>
          ) : (
            <>
              <Label htmlFor="list-username">{USERNAME_COPY[site]?.label}</Label>
              <Input
                id="list-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && ready && fetchList({ auto: canRefresh })}
                placeholder={USERNAME_COPY[site]?.placeholder}
                autoFocus
                disabled={step === 'loading-list'}
                className="mb-4"
              />
            </>
          )}
          {creating && (
            <div className="mb-4">
              <Label htmlFor="list-profile-name">Your name in the arcade</Label>
              <Input
                id="list-profile-name"
                type="text"
                value={nameTouched ? nameInput : accountName}
                onChange={(e) => { setNameTouched(true); setNameInput(e.target.value); }}
                onKeyDown={(e) => e.key === 'Enter' && ready && fetchList({ auto: canRefresh })}
                placeholder={usesFile ? 'Enter your name...' : 'Same as your username'}
                disabled={step === 'loading-list'}
              />
              {existing && (
                <p className="mt-1 text-sm text-fg-helper">
                  {hasShows && !sameAccount
                    ? `${existing.name} is already saved on this device. Next, choose whether to replace that list or add to it.`
                    : `Adds to ${existing.name}, already saved on this device.`}
                </p>
              )}
            </div>
          )}
          <button
            type="button"
            aria-expanded={showOptions}
            onClick={() => setShowOptions((v) => !v)}
            className="focus-pop mb-3 rounded-pop-sm text-sm text-fg-subtle hover:text-fg-strong"
          >
            <Icon name="chevron" className={`mr-1 transition-transform ${showOptions ? 'rotate-90' : ''}`} />
            Options
          </button>
          {showOptions && (
            <Card padding="sm" className="mb-4 space-y-3">
              <Checkbox
                label="Include shows I'm watching now"
                checked={includeCurrent}
                onChange={(e) => setIncludeCurrent(e.target.checked)}
              />
              <Checkbox
                label="Main characters only"
                checked={mainOnly}
                onChange={(e) => setMainOnly(e.target.checked)}
              />
              {!mainOnly && (
                <div className="flex flex-wrap items-center gap-3 text-fg-strong">
                  <span>Side characters need at least this many AniList favourites:</span>
                  {/* Steps by 25 — the useful range here is tens, not ones. */}
                  <NumberInput
                    size="sm"
                    min={0}
                    max={10000}
                    step={25}
                    value={minSupportingFavourites}
                    ariaLabel="Minimum favourites"
                    onChange={setMinSupportingFavourites}
                    className="w-44"
                  />
                </div>
              )}
            </Card>
          )}

          <Button
            variant="secondary"
            size="lg"
            fullWidth
            onClick={() => fetchList({ auto: canRefresh })}
            disabled={!ready || step === 'loading-list'}
          >
            {step === 'loading-list'
              ? 'Getting your list…'
              : canRefresh ? 'Update my list' : 'Get my list'}
          </Button>
          {/* The checklist is still one tap away — needed to re-fetch a show
              whose cast has grown, or to import with different settings. */}
          {step === 'loading-list' && (
            <button
              onClick={cancelListFetch}
              className="focus-pop mt-3 w-full rounded-pop-sm text-sm text-fg-subtle hover:text-fg-strong"
            >
              Cancel
            </button>
          )}
          {canRefresh && step !== 'loading-list' && (
            <button
              onClick={() => fetchList()}
              className="focus-pop mt-3 w-full rounded-pop-sm text-sm text-fg-subtle hover:text-fg-strong"
            >
              Choose which shows to add
            </button>
          )}
          {/* The way back from a list with the wrong shows in it. An update only
              ever adds, so it can never take them out. */}
          {canRefresh && hasShows && step !== 'loading-list' && (
            <button
              onClick={() => setStep('choose')}
              className="focus-pop mt-3 w-full rounded-pop-sm text-sm text-fg-subtle hover:text-fg-strong"
            >
              Replace my list
            </button>
          )}
        </div>
      )}

      {step === 'choose' && (
        <div>
          <p className="mb-2 font-display text-lg font-extrabold text-fg-strong">
            {base.name} already has {base.animeList.length} show{base.animeList.length === 1 ? '' : 's'}
          </p>
          <p className="mb-5 text-sm text-fg-helper">
            {sameAccount
              ? 'You can start over if there are shows here that don’t belong.'
              : 'Do you want to replace them, or keep them and add more?'}
          </p>
          <Button variant="primary" size="lg" fullWidth onClick={() => fetchList({ mode: 'replace' })}>
            Replace this list
          </Button>
          <p className="mt-2 mb-5 text-sm text-fg-helper">
            Starts over with only the shows from {usesFile ? 'this file' : accountName}. Shows
            you added by search or from another account will go. Nothing changes until you press Done.
          </p>
          {!sameAccount && (
            <>
              <Button variant="secondary" size="lg" fullWidth onClick={() => fetchList({ mode: 'add' })}>
                Add to this list
              </Button>
              <p className="mt-2 mb-5 text-sm text-fg-helper">
                Keeps every show already here.
                {keepsAccount
                  && ` Updates will still come from ${baseSource.username} on ${siteLabel(baseSource.site)}.`}
              </p>
            </>
          )}
          <Button variant="neutral" fullWidth onClick={() => setStep('username')}>Back</Button>
        </div>
      )}

      {step === 'list' && (
        <div>
          <Input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter…"
            aria-label="Filter anime"
            className="mb-3"
          />
          {!isFirstImport && suggested.size === 0 && (
            <Card padding="sm" className="mb-3 text-center">
              <p className="font-display font-extrabold text-fg-strong">You&rsquo;re up to date</p>
              <p className="mt-1 text-sm text-fg-helper">
                All {counts.known} shows on your {siteLabel(site)} list are here already. Changed the options? Press{' '}
                <strong className="text-fg-strong">Select all</strong> to add them again.
              </p>
            </Card>
          )}

          <div className="mb-1 flex items-center gap-3">
            {!isFirstImport && (
              <button
                onClick={() => setSelected(new Set(suggested))}
                className="focus-pop rounded-pop-sm text-sm text-fg-body hover:text-fg-strong"
              >
                Select new
              </button>
            )}
            <button
              onClick={() => setSelected(new Set(animeOptions.map((g) => g.key)))}
              className="focus-pop rounded-pop-sm text-sm text-fg-body hover:text-fg-strong"
            >
              Select all
            </button>
            <button
              onClick={() => setSelected(new Set())}
              className="focus-pop rounded-pop-sm text-sm text-fg-body hover:text-fg-strong"
            >
              Select none
            </button>
            <span className="ml-auto text-sm text-fg-subtle">{selected.size} selected</span>
          </div>

          {/* Only once there is a re-import to describe. On a first import
              "0 already imported" is noise at best and alarming at worst. */}
          {!isFirstImport && (
            <p className="mb-2 text-xs text-fg-subtle">
              {counts.new} new
              {counts.partial > 0 && ` · ${counts.partial} with a new season`}
              {counts.stale > 0 && ` · ${counts.stale} missing character details`}
              {` · ${counts.known} already added`}
            </p>
          )}

          {unmatched > 0 && (
            <p className="mb-2 text-xs text-fg-subtle">
              {unmatched} show{unmatched === 1 ? '' : 's'} on your list {unmatched === 1 ? 'isn’t' : 'aren’t'} on
              AniList, so {unmatched === 1 ? 'it was' : 'they were'} left out.
            </p>
          )}

          {!isFirstImport && (
            <Checkbox
              label="Hide shows already added"
              checked={hideImported}
              onChange={(e) => setHideImported(e.target.checked)}
              className="mb-3"
            />
          )}

          <div className="mb-4 max-h-72 space-y-2 overflow-y-auto">
            {visibleOptions.map((group) => {
              const state = importStates.get(group.key) ?? 'new';
              return (
                <label
                  key={group.key}
                  className={`flex cursor-pointer items-center gap-3 rounded-pop-sm border-2
                    border-line bg-surface-2 p-3 ${state === 'known' ? 'opacity-50' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={selected.has(group.key)}
                    onChange={() => toggleSelected(group.key)}
                    className="h-5 w-5 flex-shrink-0 accent-pop-lime"
                  />
                  {group.coverImageUrl ? (
                    <img src={group.coverImageUrl} alt="" loading="lazy" className="h-14 w-10 flex-shrink-0 rounded object-cover" />
                  ) : (
                    <div className="h-14 w-10 flex-shrink-0 rounded bg-wash" />
                  )}
                  <span className="min-w-0 flex-1 text-sm text-fg-strong">{group.title}</span>
                  {/* 'new' is already the checked majority and 'known' is dimmed
                      and unchecked, so badging either would be 200 rows of
                      decoration. The two that earn one are the states a user
                      would otherwise not know to act on: a newly aired season,
                      and a show whose saved cast predates the details the games
                      now read. */}
                  {state === 'partial' && <Badge tone="amber">New season</Badge>}
                  {state === 'stale' && <Badge tone="amber">Missing details</Badge>}
                  {state === 'known' && (
                    <span className="flex-shrink-0 text-xs text-fg-subtle">Added</span>
                  )}
                  {group.memberIds.length > 1 && (
                    <span className="flex-shrink-0 text-xs text-fg-subtle">{group.memberIds.length} entries</span>
                  )}
                </label>
              );
            })}
          </div>
          <Button
            variant="secondary"
            size="lg"
            fullWidth
            onClick={startImport}
            disabled={selected.size === 0}
          >
            {replacing ? 'Replace with' : 'Add'} {selected.size} show{selected.size === 1 ? '' : 's'}
          </Button>
        </div>
      )}

      {step === 'importing' && (
        <div className="py-6 text-center">
          <div className="mb-4 text-5xl text-fg-icon"><Icon name="hourglass" /></div>
          <p className="mb-1 font-display text-lg font-extrabold text-fg-strong">Adding characters…</p>
          <p className="mb-6 text-fg-helper">{progress.index} of {progress.total} shows</p>
          <div className="mb-6 h-3 w-full overflow-hidden rounded-pop-sm border border-ink bg-surface-2">
            <div className="h-full bg-pop-pink transition-all" style={{ width: pct }} />
          </div>
          <Button variant="neutral" onClick={cancelImport}>Cancel</Button>
        </div>
      )}

      {step === 'done' && (
        <div className="py-6 text-center">
          <div className="mb-4 text-5xl text-pop-lime"><Icon name="check" /></div>
          <p className="mb-2 font-display text-lg font-extrabold text-fg-strong">Your list is ready</p>
          <p className="mb-2 text-fg-body">It works in every game.</p>
          <p className="mb-6 text-fg-body">
            {stats?.addedAnime ?? 0} {replacing ? '' : 'new '}shows, {stats?.addedChars ?? 0} {replacing ? '' : 'new '}characters
            {/* Repairs are reported separately from additions, because a
                re-import of a list you already have adds nothing and can still
                have done the thing you ran it for — without this line that run
                reads as "0 new shows, 0 new characters" and looks like a failure. */}
            {stats?.unmatched > 0 && (
              <>
                <br />
                <span className="text-fg-subtle">
                  {stats.unmatched} show{stats.unmatched === 1 ? '' : 's'} not found on AniList, skipped
                </span>
              </>
            )}
            {stats?.updatedChars > 0 && (
              <>
                <br />
                <span className="text-pop-lime">
                  {stats.updatedChars} existing character
                  {stats.updatedChars === 1 ? '' : 's'} filled in with missing details
                </span>
              </>
            )}
          </p>
          <Button variant="success" size="lg" fullWidth onClick={finishImport}>Done</Button>
        </div>
      )}

      {step === 'error' && (
        <div className="py-6 text-center">
          <div className="mb-4 text-5xl text-pop-red"><Icon name="warning" /></div>
          {(() => {
            const { message, detail } = friendlyImportError(errorMessage, { username: usesFile ? '' : username });
            return (
              <>
                <p className={`font-display font-extrabold text-pop-red ${detail ? 'mb-2' : 'mb-6'}`}>{message}</p>
                {detail && <p className="mb-6 break-words text-xs text-fg-subtle">{detail}</p>}
              </>
            );
          })()}
          {/* MAL by username rides on a proxy; when that is unreachable the
              export file still works, so offer it rather than a retry loop. */}
          {offerFile && (
            <Button
              variant="secondary"
              size="lg"
              fullWidth
              className="mb-3"
              onClick={() => { setMalByFile(true); setStep('username'); }}
            >
              Upload my MyAnimeList file instead
            </Button>
          )}
          <Button variant="neutral" size="lg" fullWidth onClick={() => setStep('username')}>Try again</Button>
        </div>
      )}
    </Modal>
  );
}
