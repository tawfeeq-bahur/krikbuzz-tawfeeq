import { AskPanel } from '../components/AskKrik.jsx';
import { PageHeader } from '../components/ui.jsx';
import { MatchSwitch } from '../components/match.jsx';

export default function AskPage({ mode, v }) {
  return (
    <div className="page page--narrow ask-page">
      <PageHeader back title="Ask Krik" sub="Answers only from this match's data" />
      <MatchSwitch v={v} to={mode === 'demo' ? '/scorecard' : '/matches'} />
      <section className="card"><AskPanel v={v} page="ask" autoFocus /></section>
      <p className="note">Summaries, the batting pair and the win estimate are worked out from the score on your device. Other questions go to the server, which answers from stored match data and declines anything else, including predictions of who will win.</p>
    </div>
  );
}
