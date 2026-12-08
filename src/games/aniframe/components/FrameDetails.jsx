import { episodeLine } from '../labels';

// What AniFrame says under the answer's title on the shared reveal
// (shared/showGuess/QuestionReveal's `details`): which episode the frame was
// from, and when the show aired. A frame with no parsed episode (the pack keeps
// those only when nothing better exists) just has the year.
export default function FrameDetails({ question }) {
  const episode = episodeLine(question);
  return (
    <>
      {episode && <p className="mt-2 font-display font-extrabold text-pop-rust [overflow-wrap:anywhere]">{episode}</p>}
      {question?.year && <p className="mt-1 text-sm text-fg-helper">{question.year}</p>}
    </>
  );
}
