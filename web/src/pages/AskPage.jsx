import { AskPanel, SparkIcon } from '../components/AskKrik.jsx';
import { MatchSwitch, PageTitle } from '../components/match-ui.jsx';

export default function AskPage({ mode, v }) {
  return (
    <div className="page page--narrow">
      <PageTitle title="Ask Krik AI" sub="Answers come only from this match's data" right={<span className="sheet__icon"><SparkIcon size={24} /></span>} />
      <MatchSwitch v={v} to={mode === 'demo' ? '/scorecard' : '/matches'} />
      <section className="kcard askpage"><AskPanel v={v} /></section>
      <p className="source-line">Summaries, the batting pair and the win estimate are worked out from the score. Other answers come from the server, which refuses anything the data does not cover.</p>
    </div>
  );
}
