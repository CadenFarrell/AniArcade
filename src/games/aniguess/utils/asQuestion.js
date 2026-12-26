// Every question reads as one, whatever was typed: "am I human", "am I human?"
// and "am I human???" all reach the table as "am I human?". Punctuation with no
// words is no question, and comes back empty so the caller does not send it.
//
// The full-width marks are what a Japanese keyboard types.
export function asQuestion(raw) {
  const words = String(raw ?? '').trim().replace(/[\s?!.？！。]+$/u, '');
  return words ? `${words}?` : '';
}
