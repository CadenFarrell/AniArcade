// What each award takes, for the trophy page's collection (hub/RecordAchievements.jsx),
// written from this game's award() calls in rules.js. Never in the descriptor: that is
// in the hub's startup bundle, and these load with the record page's own chunk.
// hub/awards.test.js fails a title missing here or left over from a rename.
export default {
  Sharpest: 'Work out who you are in the fewest turns at the table',
  'Lucky shot': 'Guess who you are after two questions or fewer',
  'Cold read': 'Ask three or more questions without one No, then get it',
  'Sole survivor': 'Be the only one to work out who you were in a round',
  'Clean slate': 'Solve every round without a single wrong guess',
  'Slow burner': 'Take twice as many turns as the fastest, six or more, to get it',
  'Mistaken identity': 'Make the most wrong guesses about who you are',
  'The interrogator': 'Ask the most questions, ten or more',
  'Identity crisis': 'Most rounds ending without working out who you were',
  'Rage quit': 'Give up on your character the most',
};
