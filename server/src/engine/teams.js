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

// ---------------- the other showcase matches ----------------
// Every match has its own two franchises and its own 22 players: nothing is shared, so
// each one is a fully separate game.
const FIRST = ['Aarav', 'Nikhil', 'Varun', 'Suresh', 'Ankit', 'Deepak', 'Gaurav', 'Hemant', 'Jatin', 'Kunal', 'Lokesh', 'Mohit', 'Neeraj', 'Parth', 'Ritesh', 'Sahil', 'Tarun', 'Uday', 'Vivek', 'Ashwin', 'Bharat', 'Chirag', 'Dinesh'];
const LAST = ['Agarwal', 'Bhat', 'Chauhan', 'Dutta', 'Fernandes', 'Gill', 'Hegde', 'Jain', 'Kapoor', 'Lal', 'Mishra', 'Naidu', 'Oberoi', 'Pandey', 'Rao', 'Sethi', 'Thakur', 'Upadhyay', 'Venkat', 'Wadhwa', 'Yadav', 'Bose', 'Chopra', 'Desai', 'Ganguly', 'Kaul', 'Mehta', 'Nanda', 'Puri'];
const COLORS = ['#f5b700', '#2f7bff', '#2dd4a7', '#b58cff', '#ff8a5b', '#3fc1e0', '#f25f9c', '#9bd13f'];

// [code, city, nickname, home ground]
const FRANCHISES = [
  ['DEL', 'Delhi', 'Dynamos', 'Capital Park'], ['KOL', 'Kolkata', 'Comets', 'Riverside Ground'],
  ['BLR', 'Bengaluru', 'Blazers', 'Garden City Stadium'], ['HYD', 'Hyderabad', 'Hawks', 'Pearl Arena'],
  ['PUN', 'Pune', 'Panthers', 'Deccan Oval'], ['JAI', 'Jaipur', 'Jaguars', 'Pink City Ground'],
  ['AHM', 'Ahmedabad', 'Arrows', 'Sabarmati Stadium'], ['LKO', 'Lucknow', 'Lancers', 'Gomti Park'],
  ['IND', 'Indore', 'Invincibles', 'Malwa Arena'], ['NAG', 'Nagpur', 'Ninjas', 'Orange Grove Ground'],
  ['SUR', 'Surat', 'Strikers', 'Tapi Stadium'], ['VIZ', 'Vizag', 'Voyagers', 'Harbour Ground'],
  ['KOC', 'Kochi', 'Krakens', 'Backwater Arena'], ['MDU', 'Madurai', 'Mavericks', 'Temple City Oval'],
  ['CBE', 'Coimbatore', 'Chargers', 'Nilgiri Park'], ['ERD', 'Erode', 'Eagles', 'Kongu Stadium'],
  ['SLM', 'Salem', 'Stallions', 'Hillview Ground'], ['TRI', 'Trichy', 'Thunder', 'Rockfort Arena'],
  ['MYS', 'Mysuru', 'Monarchs', 'Palace Oval'], ['MNG', 'Mangaluru', 'Marlins', 'Coastline Ground'],
  ['GOA', 'Goa', 'Gladiators', 'Beachside Stadium'], ['NSK', 'Nashik', 'Nighthawks', 'Vineyard Park'],
  ['RNC', 'Ranchi', 'Rhinos', 'Steel City Ground'], ['PAT', 'Patna', 'Pirates', 'Ganga Arena'],
  ['BHU', 'Bhubaneswar', 'Bulls', 'Konark Stadium'], ['GUW', 'Guwahati', 'Gliders', 'Brahmaputra Oval'],
  ['SHM', 'Shimla', 'Snowcats', 'Ridge Ground'], ['AMR', 'Amritsar', 'Aces', 'Golden Fields'],
  ['KAN', 'Kanpur', 'Knights', 'Leather City Park'], ['VAR', 'Varanasi', 'Vipers', 'Ghat View Ground'],
  ['AGR', 'Agra', 'Avengers', 'Marble Arena'], ['UDR', 'Udaipur', 'Unicorns', 'Lakeside Stadium'],
  ['JOD', 'Jodhpur', 'Jets', 'Blue City Oval'], ['RJK', 'Rajkot', 'Raiders', 'Saurashtra Park'],
  ['VDR', 'Vadodara', 'Vikings', 'Banyan Ground'], ['DHN', 'Dehradun', 'Dragons', 'Valley Stadium'],
  ['SRN', 'Srinagar', 'Sabres', 'Chinar Fields'], ['JAM', 'Jamshedpur', 'Titans', 'Ironworks Arena'],
  ['PDY', 'Puducherry', 'Dolphins', 'Promenade Ground'], ['TVM', 'Trivandrum', 'Tuskers', 'Spice Coast Stadium'],
  ['VEL', 'Vellore', 'Warriors', 'Fort Grounds'], ['TNV', 'Tirunelveli', 'Toofans', 'Thamirabarani Oval'],
  ['HUB', 'Hubli', 'Hurricanes', 'Twin City Park'], ['AUR', 'Aurangabad', 'Falcons', 'Caves Road Ground'],
  ['RPR', 'Raipur', 'Royals', 'Central Plains Arena'], ['GWL', 'Gwalior', 'Gryphons', 'Hillfort Stadium'],
];

FRANCHISES.forEach(([code, city, short], i) => {
  TEAMS[code] = {
    code,
    name: `${city} ${short}`,
    short,
    color: COLORS[(i % 2 ? i + 3 : i) % COLORS.length],
    // 23 first names and 29 surnames are coprime, so no full name ever repeats.
    players: Array.from({ length: 11 }, (_, k) => { const n = i * 11 + k; return `${FIRST[n % FIRST.length]} ${LAST[n % LAST.length]}`; }),
  };
});

const LEAGUES = ['Krikbuzz Blitz League', 'Coastal Smash Cup', 'Southern Super Sixes', 'Metro Night Series'];

/** The first `count` matches: the original demo first, then d02, d03, ... */
export function demoMatches(count) {
  const n = Math.max(1, Math.min(count, 1 + FRANCHISES.length / 2));
  const rest = Array.from({ length: n - 1 }, (_, i) => {
    const [a, , , ground] = FRANCHISES[i * 2];
    const [b] = FRANCHISES[i * 2 + 1];
    return {
      id: `d${String(i + 2).padStart(2, '0')}`,
      title: LEAGUES[(i + 1) % LEAGUES.length],
      teamA: a,
      teamB: b,
      venue: `${ground}, ${FRANCHISES[i * 2][1]}`,
      oversPerInnings: i % 4 === 3 ? 10 : null, // every fourth one is a longer T10
    };
  });
  return [DEMO_MATCH, ...rest];
}
