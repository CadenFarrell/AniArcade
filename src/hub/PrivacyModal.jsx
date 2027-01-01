import { Button, Kana, Modal, SheetSection as Section } from '../shared/ui';
import { KANA } from '../shared/ui/kanaText';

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
export default function PrivacyModal({ onClose }) {
  return (
    <Modal onClose={onClose} width="md">
      <Kana className="block text-sm text-pop-pink">{KANA.privacy}</Kana>
      <h2 className="mb-2 font-display text-3xl font-bold text-fg-strong">Privacy</h2>
      <p className="mb-5 font-bold text-fg-strong">No ads, no tracking, and you never need an account.</p>

      <Section title="On this device">
        <li className="text-fg-body">
          Your profiles, anime lists, settings and play record are saved in this browser, and
          nowhere else unless you sign in. Deleting a profile removes it and its list. Clearing this site’s data in
          your browser removes everything.
        </li>
      </Section>

      <Section title="If you sign in with Google">
        <li className="text-fg-body">
          Your profiles, lists, settings, play record and anything you made for a game are also saved on Google
          Firebase. No other player can read them. That includes every profile on the device you sign in on.
        </li>
        <li className="text-fg-body">
          We get your name, email address and picture from Google. No other player sees them.
        </li>
        <li className="text-fg-body">
          “Delete my account” removes your save, friends, groups and online scores. Games you shared stay in the
          other players’ scores, with no name on them.
        </li>
      </Section>

      <Section title="Adding a list">
        <li className="text-fg-body">
          The username you enter is sent to AniList, Kitsu or MyAnimeList (through a small relay on
          Cloudflare) to fetch your public list. A list file is read on this device, and its shows
          are looked up on AniList.
        </li>
        <li className="text-fg-body">
          While the arcade is open, a list added by username is fetched again every few hours, so
          shows you finish there turn up here.
        </li>
        <li className="text-fg-body">
          Portraits and show covers load from AniList, AniTune’s songs from AnimeThemes, and AniFrame’s episode stills
          from Kitsu and Crunchyroll.
        </li>
      </Section>

      <Section title="Playing online">
        <li className="text-fg-body">
          A room holds each player’s name and list while you play, stored on Google Firebase under
          an id with no name in it. It is deleted when the last player leaves. A room left behind is cleared
          once it is a day old.
        </li>
        <li className="text-fg-body">
          When an online game ends, the game, the time, the room code and everyone’s place are kept
          under each player’s id, with no names or lists. Only the people who played can
          see it.
        </li>
      </Section>

      <Section title="Friends">
        <li className="text-fg-body">
          Only if you add a friend: people you add can see when this device is online, and which
          online game and room it is in. They also get your name. You see the same about them once
          they accept. Games played on one device are never shown. “Appear offline” in Settings hides you
          from all of them.
        </li>
        <li className="text-fg-body">
          Removing a friend ends it for both of you. Your friend code stays yours, and anyone who has
          it can ask to be friends.
        </li>
        <li className="text-fg-body">
          Inviting a friend to a game sends them your name, the game and the room code. The invite is
          deleted when they answer, or when the game starts.
        </li>
        <li className="text-fg-body">
          If you join a group, everyone in it sees your name and how you placed in the online games you
          all played. Being in a group doesn’t show them when you’re online. Leaving takes your name off
          its board.
        </li>
      </Section>

      <Section title="Who runs this">
        <li className="text-fg-body">
          The person who runs AniArcade can reach what is stored online, and only looks to fix a problem.
        </li>
      </Section>

      <Section title="Crash reports and feedback">
        <li className="text-fg-body">
          If the arcade crashes it sends the error, the game and page it happened on, and your
          browser version. Never a name or a list.
        </li>
        <li className="text-fg-body">
          Feedback sends what you write and which game it is about.
        </li>
      </Section>

      <p className="mb-5 text-sm text-fg-body">
        Like any website, the host (Google Firebase) sees your IP address when you visit.
      </p>

      <Button variant="secondary" fullWidth onClick={onClose} className="mt-2">
        Close
      </Button>
    </Modal>
  );
}
