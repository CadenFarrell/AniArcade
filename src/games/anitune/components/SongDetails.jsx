import { themeAndYear } from '../utils/labels';

// What AniTune says under the answer's title on the shared reveal
// (shared/showGuess/QuestionReveal's `details`): which theme it was and when,
// the song, and who sings it.
export default function SongDetails({ question }) {
  return (
    <>
      <p className="mt-2 text-fg-strong">{themeAndYear(question)}</p>
      {question.songTitle && (
        <p className="mt-1 font-display font-extrabold text-pop-blue">
          {question.songTitle}
        </p>
      )}
      {/* The performer belongs here: "oh, THAT'S who sings this" is half
          the payoff of a music quiz, and it is what AMQ shows too.
          It was briefly moved to the end-of-round recap over a spoiler
          worry that turned out to be unfounded, and the reason is worth
          recording so nobody re-derives it. A voice actor singing an ED is
          often credited under their *character's* name — but AnimeThemes
          keeps that in the artist-song pivot's `as` field, and
          questionPool's artistNames reads `a.name`. So this line says
          "Kana Hanazawa", never "Nadeko Sengoku": no character is ever
          named. (`as` is the field that would spoil. Leave it alone, or
          gate it if it is ever wanted.) */}
      {question.artists?.length > 0 && (
        <p className="text-sm text-fg-helper">{question.artists.join(', ')}</p>
      )}
    </>
  );
}
