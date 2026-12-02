// Analytics configuration.
//
// USE_MOCK_DATA = false -> (default) the dashboard uses real events: every +/-
//                          tap on a project or part counter and every count
//                          sent by the Smart Hook, saved in the stitch_events table.
// USE_MOCK_DATA = true  -> adds generated history to your projects and shows a
//                          "Simulate live session" button, for demos.
export const USE_MOCK_DATA = false;

// A new session starts when no stitch/row event arrived for this long.
export const SESSION_TIMEOUT_MS = 10 * 60 * 1000;

// Gaps longer than this inside a session are treated as a pause and are not
// counted as crochet time (so speed isn't dragged down by a coffee break).
export const IDLE_GAP_MS = 2 * 60 * 1000;

// A session counts as "live" if its last event is more recent than this.
export const LIVE_WINDOW_MS = 2 * 60 * 1000;

// Pace used for the estimated completion date: average crochet minutes per
// calendar day over this many days.
export const PACE_WINDOW_DAYS = 14;

// Speed used for ETA: average over the project's last N sessions.
export const ETA_RECENT_SESSIONS = 5;
