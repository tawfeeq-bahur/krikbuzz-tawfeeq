import { Compass } from 'lucide-react';
import { Link } from '../router.jsx';

export default function NotFound() {
  return (
    <section className="card card--dark signin-cta">
      <span className="signin-cta__icon"><Compass size={30} aria-hidden="true" /></span>
      <h1 className="display display--sm">Out of the <em>ground</em></h1>
      <p>That page doesn't exist. The live match is still going, though.</p>
      <div className="center-row"><Link to="/" className="btn btn--primary">Go home</Link><Link to="/live" className="btn btn--outline">Live match</Link></div>
    </section>
  );
}
