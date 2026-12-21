// Fictional franchises and players for the always-live demo match.
// Fictional on purpose: the AI can never be tempted to mix in real-world career stats.
export const TEAMS = {
  CHN: {
    code: 'CHN', name: 'Chennai Cyclones', short: 'Cyclones', color: '#f5b700',
    players: ['Arjun Raghavan', 'Dev Malhotra', 'Karthik Iyer', 'Rohan Saxena', 'Vikram Nair', 'Sameer Khan', 'Aditya Menon', 'Harish Pillai', 'Imran Qureshi', 'Naveen Reddy', 'Sathish Kumar'],
  },
  MUM: {
    code: 'MUM', name: 'Mumbai Monsoons', short: 'Monsoons', color: '#2f7bff',
    players: ['Kabir Shah', 'Yash Deshpande', 'Rahul Bhosale', 'Ishaan Verma', 'Tanmay Joshi', 'Farhan Sheikh', 'Pranav Kulkarni', 'Om Patil', 'Zaheer Ansari', 'Manish Rane', 'Siddharth Gokhale'],
  },
};

export const DEMO_MATCH = {
  id: 'demo',
  title: 'Krikbuzz Blitz League',
  teamA: 'CHN',
  teamB: 'MUM',
  venue: 'Marina Arena, Chennai',
};

// Bowlers are the last five players in the batting order.
export const bowlersOf = (team) => team.players.slice(6);
