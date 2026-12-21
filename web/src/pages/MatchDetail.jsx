import { useEffect, useState } from 'react';
import { ArrowLeft, MapPin, CalendarClock, Coins, Share2, ClipboardList, Bot, Info, RefreshCw, ShieldAlert, Clock } from 'lucide-react';
import { api } from '../api.js';
import { usePrefs } from '../hooks/usePrefs.jsx';
import { Link } from '../router.jsx';
import { TeamBadge, StateTag, ScoreText, teamScore, FollowStar, Segmented, fmtDate, ago, shareText } from '../components/kit.jsx';
import RealAsk from '../components/RealAsk.jsx';
import { Empty, useToast } from '../components/ui.jsx';

const cap = (s) => String(s || '').replace(/\b\w/g, (c) => c.toUpperCase());

function Innings({ inn }) {
  const topRuns = Math.max(...inn.batting.map((b) => b.runs ?? 0));
  const bestW = Math.max(...inn.bowling.map((b) => b.wickets ?? 0));
  return (
    <div className="sc2">
      <div className="sc2__total">
        <b>{inn.team}</b>
        {inn.total && <span className="num">{inn.total.runs}{inn.total.wickets < 10 ? `/${inn.total.wickets}` : ''} <small>({inn.total.overs} ov)</small></span>}
      </div>
      <div className="table-wrap">
        <table className="sc">
          <thead><tr><th scope="col">Batter</th><th scope="col">R</th><th scope="col">B</th><th scope="col">4s</th><th scope="col">6s</th><th scope="col">SR</th></tr></thead>
          <tbody>
            {inn.batting.map((b, i) => (
              <tr key={i} className={b.runs === topRuns && topRuns > 0 ? 'is-top' : ''}>
                <td className="name">{b.name}<small>{b.dismissal}</small></td>
                <td className="strong num">{b.runs ?? '-'}</td><td className="num">{b.balls ?? '-'}</td><td className="num">{b.fours ?? '-'}</td><td className="num">{b.sixes ?? '-'}</td><td className="num">{b.sr ?? '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="table-wrap">
        <table className="sc">
          <thead><tr><th scope="col">Bowler</th><th scope="col">O</th><th scope="col">M</th><th scope="col">R</th><th scope="col">W</th><th scope="col">Econ</th></tr></thead>
          <tbody>
            {inn.bowling.map((b, i) => (
              <tr key={i} className={b.wickets === bestW && bestW > 0 ? 'is-top' : ''}>
                <td className="name">{b.name}{(b.wides || b.noballs) ? <small>{b.wides ? `${b.wides} wd` : ''}{b.wides && b.noballs ? ' · ' : ''}{b.noballs ? `${b.noballs} nb` : ''}</small> : null}</td>
                <td className="num">{b.overs ?? '-'}</td><td className="num">{b.maidens ?? '-'}</td><td className="num">{b.runs ?? '-'}</td><td className="strong num">{b.wickets ?? '-'}</td><td className="num">{b.economy ?? '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function MatchDetail({ id }) {
  const toast = useToast();
  const { isFollowing, toggleFollow } = usePrefs();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('card');
  const [inn, setInn] = useState(0);

  const load = () => {
    setLoading(true);
    api(`/real/${encodeURIComponent(id)}`)
      .then((d) => { setData(d); setErr(''); setInn((i) => Math.min(i, Math.max(0, (d.scorecard?.innings.length || 1) - 1))); })
      .catch((e) => setErr(e.status === 404 ? 'This match is no longer in the current list.' : e.message))
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    load();
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 60_000);
    return () => clearInterval(t);
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (data?.match) document.title = `${data.match.name} · Krikbuzz Live`; }, [data]);

  if (!data) {
    return (
      <>
        <Link to="/matches" className="back"><ArrowLeft size={16} aria-hidden="true" />All matches</Link>
        {loading ? <div className="skeleton" style={{ height: 260, borderRadius: 24 }} /> : <section className="card"><Empty icon={ShieldAlert} title="Couldn't open this match">{err}</Empty></section>}
      </>
    );
  }

  const m = data.match;
  const sc = data.scorecard;
  async function onShare() {
    const lines = m.teams.map((t) => {
      const s = teamScore(m, t).map((x) => `${x.runs}${x.wickets < 10 ? `/${x.wickets}` : ''}${x.overs !== null ? ` (${x.overs})` : ''}`).join(' & ');
      return `${t.name} ${s || '-'}`;
    });
    const r = await shareText({ title: m.name, text: `${m.teams.map((t) => t.name.toUpperCase()).join(' vs ')}\n${lines.join('\n')}\n${m.status}` }).catch(() => 'error');
    if (r === 'copied') toast('Score copied - paste it anywhere', 'ok');
  }
  const reasonText = {
    not_started: 'The full scorecard appears once the match starts.',
    quota: "Today's free data allowance is used up, so the full scorecard can't load right now. The score above still updates.",
    unavailable: "The full scorecard isn't available for this match yet.",
  };

  return (
    <>
      <Link to="/matches" className="back"><ArrowLeft size={16} aria-hidden="true" />All matches</Link>
      <section className={`card card--dark mhead ${m.state === 'live' ? 'is-live' : ''}`}>
        <div className="mhead__top">
          <StateTag state={m.state} />
          {m.format && <span className="tag tag--fmt">{m.format}</span>}
          <span className="mhead__series">{m.series || m.name}</span>
          <button className="icon-btn icon-btn--ghost" onClick={onShare} aria-label="Share score"><Share2 size={17} aria-hidden="true" /></button>
        </div>
        <div className="mhead__teams">
          {m.teams.map((t) => (
            <div key={t.name} className="mhead__team">
              <TeamBadge team={t} size={52} />
              <div className="mhead__tname">
                <span>{t.name}</span>
                <FollowStar on={isFollowing(t.name)} onClick={() => { toggleFollow(t.name); toast(isFollowing(t.name) ? `Unfollowed ${t.name}` : `Following ${t.name} - their games show first`, 'ok'); }} label={`${isFollowing(t.name) ? 'Unfollow' : 'Follow'} ${t.name}`} />
              </div>
              <ScoreText inns={teamScore(m, t)} state={m.state} />
            </div>
          ))}
        </div>
        <div className={`mhead__status ${m.state}`}>{m.status}</div>
        <div className="mhead__meta">
          {m.venue && <span><MapPin size={13} aria-hidden="true" />{m.venue}</span>}
          {m.startsAt && <span><CalendarClock size={13} aria-hidden="true" />{fmtDate(m.startsAt, { weekday: 'short' })}</span>}
          {sc?.toss && <span><Coins size={13} aria-hidden="true" />{cap(sc.toss.winner)} won the toss, chose to {sc.toss.choice}</span>}
        </div>
      </section>

      <Segmented label="Match sections" value={tab} onChange={setTab} className="seg--wide" options={[
        { id: 'card', label: 'Scorecard', icon: ClipboardList },
        { id: 'ask', label: 'Ask AI', icon: Bot },
        { id: 'info', label: 'Info', icon: Info },
      ]} />

      {tab === 'card' && (
        <section className="card">
          {sc?.innings?.length ? (
            <>
              {sc.innings.length > 1 && (
                <div className="card__body" style={{ paddingTop: 14 }}>
                  <Segmented label="Innings" value={String(inn)} onChange={(v) => setInn(Number(v))} options={sc.innings.map((x, i) => ({ id: String(i), label: x.inning.replace(/ innings/, '') }))} />
                </div>
              )}
              <Innings inn={sc.innings[inn]} />
              <p className="source-line"><Clock size={12} aria-hidden="true" />Scorecard {sc.final ? 'final' : `updated ${ago(data.fetchedAt)}`} · CricketData.org</p>
            </>
          ) : <Empty icon={ClipboardList} title="No scorecard yet">{reasonText[data.reason] || reasonText.unavailable}</Empty>}
        </section>
      )}
      {tab === 'ask' && (
        <section className="card"><div className="card__head"><h2 className="card__title"><Bot size={18} aria-hidden="true" />Ask about this match</h2></div><div className="card__body"><RealAsk m={m} hasScorecard={!!sc} /></div></section>
      )}
      {tab === 'info' && (
        <section className="card">
          <dl className="info-list">
            <div><dt>Match</dt><dd>{m.name}</dd></div>
            {m.series && <div><dt>Series</dt><dd>{m.series}</dd></div>}
            {m.format && <div><dt>Format</dt><dd>{m.format}</dd></div>}
            {m.venue && <div><dt>Venue</dt><dd>{m.venue}</dd></div>}
            {m.startsAt && <div><dt>Starts</dt><dd>{fmtDate(m.startsAt, { weekday: 'long', year: 'numeric' })}</dd></div>}
            {sc?.toss && <div><dt>Toss</dt><dd>{cap(sc.toss.winner)}, chose to {sc.toss.choice}</dd></div>}
            {sc?.winner && <div><dt>Winner</dt><dd>{sc.winner}</dd></div>}
            <div><dt>Status</dt><dd>{m.status}</dd></div>
            <div><dt>Source</dt><dd>CricketData.org official scores</dd></div>
          </dl>
        </section>
      )}
      <div className="center-row"><button className="btn btn--outline btn--sm" onClick={load} disabled={loading}><RefreshCw size={14} className={loading ? 'spin' : ''} aria-hidden="true" />Refresh</button></div>
    </>
  );
}
