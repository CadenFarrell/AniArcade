// How a frame's episode is named on the reveal and in the results' recap.
export function episodeLine(question) {
  const n = question?.episode?.n;
  const title = question?.episode?.title;
  if (n && title) return `Episode ${n}: ${title}`;
  if (n) return `Episode ${n}`;
  return '';
}
