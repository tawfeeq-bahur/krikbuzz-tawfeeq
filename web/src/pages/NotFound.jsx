import { Compass } from 'lucide-react';
import { Link } from '../router.jsx';
import { Empty } from '../components/ui.jsx';

export default function NotFound() {
  return (
    <div className="page page--narrow">
      <div className="group" style={{ marginTop: 'var(--s-8)' }}>
        <Empty icon={Compass} title="This page doesn't exist" action={<div className="split2"><Link to="/" className="btn btn--primary">Go home</Link><Link to="/matches" className="btn btn--secondary">Matches</Link></div>}>
          The link may be old or mistyped.
        </Empty>
      </div>
    </div>
  );
}
