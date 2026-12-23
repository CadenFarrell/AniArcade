import { Button, Kana, Modal, SheetSection as Section } from '../shared/ui';
import { ART, FONTS, MUSIC, SOUND_PACK } from '../shared/ui/credits';
import { GAME_ART_CREDITS } from '../shared/ui/gameArtCredits';
import { KANA } from '../shared/ui/kanaText';

// Who made the prints, the sounds and the type. Nothing here legally requires a
// credit — the art and sounds are CC0 and the fonts are OFL — but a page built on
// other people's work should say whose it is, and the reproduction record in
// credits.js is only useful if somebody can see it exists. The game tiles get a
// line of their own: they are the player's own characters, not the app's art.
export default function CreditsModal({ onClose }) {
  return (
    <Modal onClose={onClose} width="md">
      <Kana className="block text-sm text-pop-pink">{KANA.credits}</Kana>
      <h2 className="mb-2 font-display text-3xl font-bold uppercase text-fg-strong">Credits</h2>
      {/* First, above every credit: the arcade is built on other people's
          shows, and says so before it says anything else. The hub's footer
          carries the short form, so nobody has to open this to learn it. */}
      <p className="mb-5 text-sm text-fg-body">
        AniArcade is a fan project. It is not affiliated with or endorsed by any anime studio or
        publisher, or by AniList, MyAnimeList, Kitsu, AnimeThemes or Crunchyroll. Characters, titles,
        songs and episode stills belong to their owners.
      </p>

      <Section title="Game tiles">
        <li className="text-fg-body">
          The characters on the game tiles come from your own anime list, drawn fresh each visit.
          Portraits are loaded from AniList and belong to their creators.
        </li>
      </Section>

      <Section title="Episode stills">
        <li className="text-fg-body">
          AniFrame’s frames are episode stills listed on AniList and loaded from Crunchyroll. They belong
          to their creators.
        </li>
      </Section>

      {/* MIT asks for its notice to travel with the data; the looks in the fact
          pack are a sliver of it, but the credit costs one line. */}
      <Section title="Character looks">
        <li className="text-fg-body">
          Hair and eye colours in AniQuiz, AniOut and AniName come from DeepGHS’s Anime Character Index (MIT),
          built from Danbooru tags.
        </li>
      </Section>

      <Section title="Prints">
        {[...Object.values(ART), ...Object.values(GAME_ART_CREDITS)].map((a) => <ArtCredit key={a.url} art={a} />)}
      </Section>

      <Section title="Sounds">
        <li>
          <a href={SOUND_PACK.url} target="_blank" rel="noreferrer" className="focus-pop font-bold underline decoration-2 underline-offset-2">
            {SOUND_PACK.title}
          </a>
          <span className="text-fg-body"> — {SOUND_PACK.artist}. {SOUND_PACK.licence}.</span>
        </li>
      </Section>

      <Section title="Music">
        {MUSIC.map((m) => (
          <li key={m.src}>
            <a href={m.url} target="_blank" rel="noreferrer" className={LINK}>{m.title}</a>
            <span className="text-fg-body"> — {m.artist}. {m.source}. {m.licence}.</span>
          </li>
        ))}
      </Section>

      <Section title="Type">
        {FONTS.map((f) => (
          <li key={f.title}>
            <span className="font-bold">{f.title}</span>
            <span className="text-fg-body"> — {f.artist}. {f.licence}.</span>
          </li>
        ))}
      </Section>

      <Button variant="secondary" fullWidth onClick={onClose} className="mt-2">
        Close
      </Button>
    </Modal>
  );
}

const LINK = 'focus-pop font-bold underline decoration-2 underline-offset-2';

function ArtCredit({ art }) {
  return (
    <li>
      <a href={art.url} target="_blank" rel="noreferrer" className={LINK}>
        {art.title}
      </a>
      <span className="text-fg-body"> — {art.artist}, {art.date}. {art.source}. {art.licence}.</span>
    </li>
  );
}
