import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Banner } from '../ui';
import { useProfile } from '../hooks/useProfile';
import { loadNames, readNameStyle, writeNameStyle } from '../services/nameStyle';
import { NAME_STYLES, cleanNameStyle, inNameStyle } from '../utils/dubNames';
import { resolveActiveProfileId } from '../utils/profileStats';
import { ProfileContext } from './profileContext';

// The single owner of profile state for the whole app.
//
// useProfile() on its own is stateless — every consumer re-reads localStorage
// independently, so a profile edited in one component never re-renders any
// other. That was invisible while each screen asked for a name and used only
// its own answer; it is fatal once the hub picks one profile that every game
// inherits. So: one provider holds the map, and every write goes through it.
//
// Consumers therefore import useProfileStore, not useProfile. useProfile is now
// the storage layer underneath this file.
export default function ProfileProvider({ children }) {
  const {
    getAllProfiles,
    loadOrCreateProfile,
    saveProfile: persistProfile,
    deleteProfile: purgeProfile,
    getActiveProfileId,
    setActiveProfileId: persistActiveId,
  } = useProfile();

  // As stored. Everything handed OUT below has its characters in the names this
  // device reads (utils/dubNames.js), whichever they were saved under.
  const [saved, setProfiles] = useState(() => getAllProfiles());
  const [nameStyle, setStyle] = useState(readNameStyle);
  // The name table downloads after the hub has painted. Only a device with one
  // of those characters saved has anything to redraw when it lands. A failed
  // download leaves the names as they were saved.
  const [tableHere, setTableHere] = useState(false);
  useEffect(() => {
    let gone = false;
    import('../utils/dubNameTable').then(() => {
      const renamed = (p) => NAME_STYLES.some((style) => inNameStyle(p, style) !== p);
      if (!gone && Object.values(profilesRef.current).some(renamed)) setTableHere(true);
    }).catch(() => {});
    return () => { gone = true; };
  }, []);
  // The Japanese way's list of family-first names, the same story: only a device
  // reading names that way downloads it, and names turn round when it lands.
  const [turnedHere, setTurnedHere] = useState(false);
  useEffect(() => {
    if (nameStyle !== 'japanese') return undefined;
    let gone = false;
    loadNames(nameStyle).then(() => { if (!gone) setTurnedHere(true); }, () => {});
    return () => { gone = true; };
  }, [nameStyle]);
  const profiles = useMemo(
    () => Object.fromEntries(Object.entries(saved).map(([id, p]) => [id, inNameStyle(p, nameStyle)])),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the tables arriving change what inNameStyle answers
    [saved, nameStyle, tableHere, turnedHere],
  );
  const setNameStyle = useCallback((style) => {
    writeNameStyle(style);
    setStyle(cleanNameStyle(style));
  }, []);
  const [activeId, setActiveId] = useState(() =>
    // `saved`, not a second getAllProfiles(): a long list is hundreds of KB to parse.
    resolveActiveProfileId(saved, getActiveProfileId())
  );

  // Set when a write to localStorage did not stick. Held here rather than in
  // whichever screen triggered the save, because the write that matters most —
  // an AniList import — is worth hours, and the player may well have navigated
  // away from the import screen before the failure would otherwise show.
  const [storageError, setStorageError] = useState(false);

  // The map as of the last write, not as of the last render.
  //
  // This ref is load-bearing, not an optimisation. Two writes in one event
  // handler — say `saveProfile(merged); selectProfile(id)` — both close over the
  // same render's `profiles`. Without the ref the second call reads the stale
  // pre-merge profile, re-stamps it, and persists it back over the first write,
  // silently throwing away everything the merge just added.
  const profilesRef = useRef(saved);

  const commitProfiles = useCallback((next) => {
    // eslint-disable-next-line react-hooks/immutability -- a ref, and load-bearing: see above
    profilesRef.current = next;
    setProfiles(next);
  }, []);

  const saveProfile = useCallback((profile) => {
    const persisted = persistProfile(profile);
    setStorageError(!persisted);
    // Committed either way, deliberately: a profile that failed to persist is
    // still the right thing to show for the rest of this session, and dropping
    // it here would lose the data twice over.
    commitProfiles({ ...profilesRef.current, [profile.id]: profile });
    return persisted;
  }, [persistProfile, commitProfiles]);

  // Stamping lastUsedAt here (rather than at game start) is what orders the
  // picker: the profile you actually play with floats to the top on its own,
  // with no separate "recents" list to keep in sync.
  const selectProfile = useCallback((id) => {
    setActiveId(id);
    persistActiveId(id);
    const profile = profilesRef.current[id];
    if (!profile) return;
    const stamped = { ...profile, lastUsedAt: Date.now() };
    persistProfile(stamped);
    commitProfiles({ ...profilesRef.current, [id]: stamped });
  }, [persistActiveId, persistProfile, commitProfiles]);

  // Load-or-create *without* touching who is active. The pass-and-play setup
  // screens use this: adding your friend to a local game must not make the hub
  // decide your friend is you.
  const ensureProfile = useCallback((name) => {
    const { profile, isNew } = loadOrCreateProfile(name);
    commitProfiles({ ...profilesRef.current, [profile.id]: profile });
    return { profile: inNameStyle(profile, nameStyle), isNew };
  }, [loadOrCreateProfile, commitProfiles, nameStyle]);

  // Returns the profile either way — an existing one if the name folds onto it,
  // which is exactly the near-miss case the picker exists to prevent. Callers
  // can tell the difference from `isNew` if they need to.
  const createProfile = useCallback((name) => {
    const { profile, isNew } = loadOrCreateProfile(name);
    const stamped = { ...profile, lastUsedAt: Date.now() };
    persistProfile(stamped);
    commitProfiles({ ...profilesRef.current, [stamped.id]: stamped });
    setActiveId(stamped.id);
    persistActiveId(stamped.id);
    return { profile: inNameStyle(stamped, nameStyle), isNew };
  }, [loadOrCreateProfile, persistProfile, persistActiveId, commitProfiles, nameStyle]);

  const removeProfile = useCallback((id) => {
    purgeProfile(id);
    const next = { ...profilesRef.current };
    delete next[id];
    // Re-resolve rather than clearing: deleting whoever was active should land
    // on the next best profile, not on "no profile selected".
    const nextActive = resolveActiveProfileId(next, activeId === id ? null : activeId);
    commitProfiles(next);
    setActiveId(nextActive);
    persistActiveId(nextActive);
  }, [purgeProfile, activeId, persistActiveId, commitProfiles]);

  // A profile as of the last write, as it is stored, for code that waited on the network and is
  // about to merge into it (useAutoRefreshList). Merging into the copy it
  // started with would undo whatever changed during the wait, for the
  // profilesRef reason above.
  const getProfile = useCallback((id) => profilesRef.current[id] ?? null, []);

  // Storage changed underneath: another device's save arrived (services/account.js).
  // Without this the copy held here would be written back over it.
  const reloadProfiles = useCallback(() => {
    const next = getAllProfiles();
    commitProfiles(next);
    setActiveId(resolveActiveProfileId(next, getActiveProfileId()));
  }, [getAllProfiles, getActiveProfileId, commitProfiles]);

  const value = useMemo(() => ({
    profiles,
    activeId,
    activeProfile: activeId ? profiles[activeId] ?? null : null,
    getProfile,
    selectProfile,
    createProfile,
    ensureProfile,
    saveProfile,
    removeProfile,
    nameStyle,
    setNameStyle,
    reloadProfiles,
  }), [reloadProfiles, nameStyle, setNameStyle, profiles, activeId, getProfile, selectProfile, createProfile, ensureProfile, saveProfile, removeProfile]);

  return (
    <ProfileContext.Provider value={value}>
      {storageError && (
        <div className="fixed inset-x-0 top-0 z-50 mx-auto max-w-2xl p-3">
          <Banner tone="danger" onDismiss={() => setStorageError(false)}>
            <strong className="font-black">Your profile didn’t save.</strong>{' '}
            Browser storage is full or blocked. Delete a profile you don’t use, then try again.
          </Banner>
        </div>
      )}
      {children}
    </ProfileContext.Provider>
  );
}
