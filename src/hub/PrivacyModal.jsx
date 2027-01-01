import Sheet, { SheetList } from '../shared/components/Sheet';
import { Button } from '../shared/ui';

// What the arcade keeps and what it sends, in plain words. Opened from the
// hub's footer, beside Feedback and Credits.
//
// EVERY SENTENCE HERE IS A CLAIM ABOUT THE CODE, and a note that has drifted
// from what the app does is worse than no note. Each one rests on:
//
//   no ads, no tracking          nothing in the app loads an analytics or ad
//                                script; without the optional Google sign-in a
//                                device is Firebase's anonymous user
//                                (services/firebase.js), and only for online play
//   signing in                   services/account.js: the email is Google's, kept by
//                                Firebase and on this device (aniarcade_account),
//                                and shown to nobody. What is saved is
//                                utils/accountSave.js's PARTS, in saves/{uid},
//                                which the rules let no other player read;
//                                deleteAccount lists what goes
//   who runs this                the owner of the Firebase project, whom no rule
//                                binds: so never "only you can read it"
//   on this device               profiles, prefs, history and achievements are
//                                localStorage (hooks/useProfile.js and the rest);
//                                deleting a profile removes the profile and its
//                                list, NOT its play record — so the sentence
//                                promises everything only for clearing site data
//   importing a list             services/listSources.js: AniList and Kitsu
//                                directly, MyAnimeList through workers/mal-proxy
//                                (Cloudflare); a file is parsed here
//                                (utils/listImport.js) and its shows looked up
//                                on AniList. hooks/useAutoRefreshList.js
//                                re-fetches a username list every
//                                AUTO_REFRESH_MS (6h) while the hub is open.
//                                Portraits and covers are AniList's CDN (a
//                                visitor with no list too: hub/popularArt.js);
//                                AniTune's songs are AnimeThemes;
//                                AniFrame's episode stills are Kitsu's
//                                and Crunchyroll's CDNs (public/stills/ names them)
//   playing online               the room copies each player's profile into
//                                rooms/{code} (.claude/rules/online-rooms.md);
//                                the last one out deletes it, and the next room
//                                made sweeps any a day old (useRoomCore.js)
//   friends                      services/friends.js: nothing on a device with no
//                                friend, request or code; status/{uid} is
//                                readable only by the people in that device's
//                                own list, and is deleted by the server when
//                                the connection drops (database.rules.json)
//   groups                       services/groups.js: names and copies of saved
//                                games in groups/{gid} and groupResults/{gid},
//                                readable by its members
//   crash reports and feedback   services/crashReport.js's buildCrashReport and
//                                FeedbackModal's sendReport: those fields only
//
// Change any of those — a new thing stored, a new service contacted, a new
// field on a report — and change the sentence with it.
//
// Short lines, one fact each: it was twice as long, and nobody reads a long one.
const SECTIONS = [
  ['On this device', [
    'Your profiles, lists and play record stay in this browser unless you sign in. Clearing this site’s data removes them.',
  ]],
  ['Playing online', [
    'A room keeps each player’s name and list on Google Firebase until everyone leaves, or about a day if it’s left behind.',
    'A finished game keeps the game, time, room code and places, with no names. Only its players can see it.',
  ]],
  ['Adding a list', [
    'Your username goes to AniList, Kitsu or MyAnimeList (through a Cloudflare relay) to get your public list, and again every few hours while you’re here.',
    'A list file is read here, and its shows are looked up on AniList.',
    'Pictures, songs and stills load from AniList, AnimeThemes, Kitsu and Crunchyroll.',
  ]],
  ['If you sign in with Google', [
    'Every profile here is also saved on Google Firebase, with its list, settings and play record. No other player can read it.',
    'We get your name, email and picture from Google. No other player sees them.',
    '“Delete my account” removes your save, friends, groups and online scores. Shared games stay in the other players’ scores, without your name.',
  ]],
  ['Friends and groups', [
    'People you add see your name, when you’re online, and your online game and room. “Appear offline” in Settings hides you.',
    'An invite sends your name, the game and the room code. It’s deleted once it’s answered or the game starts.',
    'A group sees your name and your places in games you all played, but not when you’re online.',
    'Anyone with your friend code can ask to be friends. Removing a friend ends it for both of you.',
  ]],
  ['Reports and hosting', [
    'A crash sends the error, the game, the page and your browser version. Never a name or a list.',
    'Feedback sends your message and the game it’s about.',
    'The person who runs AniArcade can reach what is stored online, and only looks to fix a problem.',
    'The host (Google Firebase) sees your IP address, as any website’s does.',
  ]],
];

export default function PrivacyModal({ onClose }) {
  return (
    <Sheet
      title="Privacy"
      label="What the arcade keeps"
      onClose={onClose}
      intro={<p className="text-base font-bold text-fg-strong">No ads, no tracking, and you never need an account.</p>}
      footer={<Button variant="primary" size="xl" fullWidth onClick={onClose}>Close</Button>}
    >
      {SECTIONS.map(([title, items]) => <SheetList key={title} title={title} items={items} />)}
    </Sheet>
  );
}
