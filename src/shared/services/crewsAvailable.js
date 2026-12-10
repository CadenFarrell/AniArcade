// Whether this build has a database for the crew board (services/crew.js), read
// off the same two variables services/firebase.js checks WITHOUT importing it
// (that import is the SDK). A file of its own so the hub's top bar can ask
// without pulling the crew service into the startup bundle, which loads on
// demand (HubScreen's outbox flush) like the board itself.
export const crewsAvailable = Boolean(
  import.meta.env.VITE_FIREBASE_API_KEY && import.meta.env.VITE_FIREBASE_DATABASE_URL,
);
