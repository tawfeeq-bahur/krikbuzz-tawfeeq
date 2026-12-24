// The overs this fan has called in this tab, so "your points are in" shows only for those.
const KEY = 'kb.calls';
const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || []; } catch { return []; } };
const id = (matchId, o) => `${matchId}:${o.cycle}:${o.innings}:${o.over}`;
export const rememberCall = (matchId, o) => { try { sessionStorage.setItem(KEY, JSON.stringify([...read(), id(matchId, o)].slice(-60))); } catch { /* private mode */ } };
export const didCall = (matchId, o) => read().includes(id(matchId, o));
