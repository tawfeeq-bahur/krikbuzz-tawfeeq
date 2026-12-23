// Chat lives inside Match centre now. Old links to /chat land on its Chat tab.
import { useEffect } from 'react';
import { navigate } from '../router.jsx';

export default function ChatPage() {
  useEffect(() => { navigate('/?tab=chat', { replace: true }); }, []);
  return null;
}
