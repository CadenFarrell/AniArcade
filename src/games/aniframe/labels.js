// How a frame's episode is named on the reveal and in the results' recap.
export function episodeLine(question) {
  const n = question?.episode?.n;
  const title = question?.episode?.title;
  const season = question?.season ? `Season ${question.season}` : '';
  const episode = n ? `${season ? 'episode' : 'Episode'} ${n}${title ? `: ${title}` : ''}` : '';
  return [season, episode].filter(Boolean).join(', ');
}
