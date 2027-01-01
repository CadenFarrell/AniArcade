import { Fragment } from 'react';
import Sheet, { SheetList } from '../shared/components/Sheet';
import { Button } from '../shared/ui';
import { ART, FONTS, LOGO, MUSIC, SOUND_PACKS } from '../shared/ui/credits';

// Who made the logo, the prints, the sounds and the type. Nothing here legally requires a
// credit — the art and sounds are CC0 and the fonts are OFL — but a page built on
// other people's work should say whose it is, and the reproduction record in
// credits.js is only useful if somebody can see it exists. The game tiles get a
// line of their own: they are the player's own characters, not the app's art.
export default function CreditsModal({ onClose }) {
  return (
    <Sheet
      title="Credits"
      label="Who made what"
      onClose={onClose}
      // First, above every credit: the arcade is built on other people's
      // shows, and says so before it says anything else. The hub's footer
      // carries the short form, so nobody has to open this to learn it.
      intro={(
        <p className="text-sm text-fg-body">
          AniArcade is a fan project, not affiliated with or endorsed by any anime studio or publisher, or by
          AniList, MyAnimeList, Kitsu, AnimeThemes or Crunchyroll. Characters, titles, songs and stills
          belong to their owners. The art, sounds and music credited here are public domain (CC0) unless they say
          otherwise.
        </p>
      )}
      footer={<Button variant="primary" size="xl" fullWidth onClick={onClose}>Close</Button>}
    >
      {/* MIT asks for its notice to travel with the data; the looks in the fact
          pack are a sliver of it, but the credit costs one line. */}
      <SheetList
        title="Characters and stills"
        items={[
          'Characters and covers load from AniList. AniFrame’s episode stills load from Kitsu and Crunchyroll.',
          'Hair and eye colours come from DeepGHS’s Anime Character Index (MIT), built from Danbooru tags.',
        ]}
      />
      <SheetList title="Sounds" items={byArtist(SOUND_PACKS)} />
      <SheetList title="Music" items={byArtist(MUSIC)} />
      <SheetList title="Logo and Kachi" items={byArtist([LOGO])} />
      <SheetList title="Prints" items={byArtist(Object.values(ART))} />
      <SheetList title="Type" items={byArtist(FONTS)} />
    </Sheet>
  );
}

const Work = ({ title, url }) => (url
  ? <a href={url} target="_blank" rel="noreferrer" className="focus-pop font-bold text-fg-strong underline decoration-2 underline-offset-2">{title}</a>
  : <span className="font-bold text-fg-strong">{title}</span>);

// A line an artist, with everything of theirs on it: a line a song said one name five times. The
// licence is printed only where it is not the CC0 the intro has already given for all of them.
function byArtist(works) {
  return [...new Set(works.map((w) => w.artist))].map((artist) => {
    const theirs = works.filter((w) => w.artist === artist);
    const licences = [...new Set(theirs.map((w) => w.licence))].filter((l) => !l.includes('CC0'));
    return (
      <Fragment key={artist}>
        {artist}: {theirs.map((w, i) => <Fragment key={w.title}>{i > 0 && ', '}<Work {...w} /></Fragment>)}
        {licences.length > 0 && ` (${licences.join(', ')})`}
      </Fragment>
    );
  });
}
