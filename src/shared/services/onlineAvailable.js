// Whether this build has a database for friends, groups and joining a room, read
// off the same two variables services/firebase.js checks WITHOUT importing it
// (that import is the SDK). A file of its own so the hub's top bar can ask
// without pulling the friends service into the startup bundle, which loads on
// demand like the Friends page itself.
export const onlineAvailable = Boolean(
  import.meta.env.VITE_FIREBASE_API_KEY && import.meta.env.VITE_FIREBASE_DATABASE_URL,
);
