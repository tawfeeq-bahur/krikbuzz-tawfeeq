// Real franchise names and logos (web/public/teams), with made-up players: no real
// cricketer is ever given a score they didn't make. Every match is labelled Simulated.
export const TEAMS = {
  CSK: {
    code: 'CSK', name: 'Chennai Super Kings', short: 'Super Kings', color: '#F2C200', img: '/teams/CSK.webp',
    players: ['Arjun Raghavan', 'Dev Malhotra', 'Karthik Iyer', 'Rohan Saxena', 'Vikram Nair', 'Sameer Khan', 'Aditya Menon', 'Harish Pillai', 'Imran Qureshi', 'Naveen Reddy', 'Sathish Kumar'],
  },
  MI: {
    code: 'MI', name: 'Mumbai Indians', short: 'Indians', color: '#1F55D6', img: '/teams/MI.webp',
    players: ['Kabir Shah', 'Yash Deshpande', 'Rahul Bhosale', 'Ishaan Verma', 'Tanmay Joshi', 'Farhan Sheikh', 'Pranav Kulkarni', 'Om Patil', 'Zaheer Ansari', 'Manish Rane', 'Siddharth Gokhale'],
  },
};

export const DEMO_MATCH = {
  id: 'demo',
  title: 'Indian Premier League',
  teamA: 'CSK',
  teamB: 'MI',
  venue: 'MA Chidambaram Stadium, Chennai',
};

// Bowlers are the last five players in the batting order.
export const bowlersOf = (team) => team.players.slice(6);

// ---------------- the other showcase matches ----------------
// Every match has its own two franchises and its own 22 players: nothing is shared, so
// each one is a fully separate game.
const FIRST = ['Aarav', 'Nikhil', 'Varun', 'Suresh', 'Ankit', 'Deepak', 'Gaurav', 'Hemant', 'Jatin', 'Kunal', 'Lokesh', 'Mohit', 'Neeraj', 'Parth', 'Ritesh', 'Sahil', 'Tarun', 'Uday', 'Vivek', 'Ashwin', 'Bharat', 'Chirag', 'Dinesh'];
const LAST = ['Agarwal', 'Bhat', 'Chauhan', 'Dutta', 'Fernandes', 'Gill', 'Hegde', 'Jain', 'Kapoor', 'Lal', 'Mishra', 'Naidu', 'Oberoi', 'Pandey', 'Rao', 'Sethi', 'Thakur', 'Upadhyay', 'Venkat', 'Wadhwa', 'Yadav', 'Bose', 'Chopra', 'Desai', 'Ganguly', 'Kaul', 'Mehta', 'Nanda', 'Puri'];

// [code, name, short, home ground, league, colour]. Teams sit in pairs: each pair is one match.
const IPL = 'Indian Premier League', BBL = 'Big Bash League', PSL = 'Pakistan Super League', CPL = 'Caribbean Premier League';
const SA20 = 'SA20', HUN = 'The Hundred', MLC = 'Major League Cricket', ILT = 'ILT20';
const FRANCHISES = [
  ['RCB', 'Royal Challengers Bengaluru', 'Royal Challengers', 'M. Chinnaswamy Stadium, Bengaluru', IPL, '#C8102E'], ['KKR', 'Kolkata Knight Riders', 'Knight Riders', 'Eden Gardens, Kolkata', IPL, '#3A225D'],
  ['SRH', 'Sunrisers Hyderabad', 'Sunrisers', 'Rajiv Gandhi Stadium, Hyderabad', IPL, '#F26522'], ['RR', 'Rajasthan Royals', 'Royals', 'Sawai Mansingh Stadium, Jaipur', IPL, '#E73895'],
  ['DC', 'Delhi Capitals', 'Capitals', 'Arun Jaitley Stadium, Delhi', IPL, '#17449B'], ['PBKS', 'Punjab Kings', 'Kings', 'Maharaja Yadavindra Singh Stadium, Mullanpur', IPL, '#D71920'],
  ['GT', 'Gujarat Titans', 'Titans', 'Narendra Modi Stadium, Ahmedabad', IPL, '#1C2C5B'], ['LSG', 'Lucknow Super Giants', 'Super Giants', 'Ekana Stadium, Lucknow', IPL, '#0057E2'],
  ['SIX', 'Sydney Sixers', 'Sixers', 'Sydney Cricket Ground, Sydney', BBL, '#E5097F'], ['STA', 'Melbourne Stars', 'Stars', 'Melbourne Cricket Ground, Melbourne', BBL, '#008C44'],
  ['REN', 'Melbourne Renegades', 'Renegades', 'Marvel Stadium, Melbourne', BBL, '#E2211C'], ['HEA', 'Brisbane Heat', 'Heat', 'The Gabba, Brisbane', BBL, '#00A3AD'],
  ['SCO', 'Perth Scorchers', 'Scorchers', 'Perth Stadium, Perth', BBL, '#F7901E'], ['HUR', 'Hobart Hurricanes', 'Hurricanes', 'Bellerive Oval, Hobart', BBL, '#6A2C91'],
  ['KK', 'Karachi Kings', 'Kings', 'National Stadium, Karachi', PSL, '#0072BC'], ['LQ', 'Lahore Qalandars', 'Qalandars', 'Gaddafi Stadium, Lahore', PSL, '#7CB342'],
  ['IU', 'Islamabad United', 'United', 'Rawalpindi Cricket Stadium, Rawalpindi', PSL, '#E4002B'], ['PZ', 'Peshawar Zalmi', 'Zalmi', 'Arbab Niaz Stadium, Peshawar', PSL, '#F5B400'],
  ['QG', 'Quetta Gladiators', 'Gladiators', 'Bugti Stadium, Quetta', PSL, '#5B2C83'], ['MS', 'Multan Sultans', 'Sultans', 'Multan Cricket Stadium, Multan', PSL, '#2E7D32'],
  ['TKR', 'Trinbago Knight Riders', 'Knight Riders', "Queen's Park Oval, Port of Spain", CPL, '#4B2A7B'], ['GAW', 'Guyana Amazon Warriors', 'Amazon Warriors', 'Providence Stadium, Guyana', CPL, '#2E8B3A'],
  ['ABF', 'Antigua & Barbuda Falcons', 'Falcons', 'Sir Vivian Richards Stadium, Antigua', CPL, '#C62828'], ['JT', 'Jamaica Tallawahs', 'Tallawahs', 'Sabina Park, Kingston', CPL, '#1B8F3A'],
  ['SKN', 'St Kitts & Nevis Patriots', 'Patriots', 'Warner Park, Basseterre', CPL, '#D32F2F'], ['SLK', 'Saint Lucia Kings', 'Kings', 'Daren Sammy Stadium, Gros Islet', CPL, '#29A8E0'],
  ['MICT', 'MI Cape Town', 'MI Cape Town', 'Newlands, Cape Town', SA20, '#1F55D6'], ['JSK', 'Joburg Super Kings', 'Super Kings', 'Wanderers Stadium, Johannesburg', SA20, '#F2C200'],
  ['DSG', "Durban's Super Giants", 'Super Giants', 'Kingsmead, Durban', SA20, '#0B6FB8'], ['PR', 'Paarl Royals', 'Royals', 'Boland Park, Paarl', SA20, '#E73895'],
  ['PC', 'Pretoria Capitals', 'Capitals', 'SuperSport Park, Centurion', SA20, '#17449B'], ['SEC', 'Sunrisers Eastern Cape', 'Sunrisers', "St George's Park, Gqeberha", SA20, '#F26522'],
  ['MIL', 'MI London', 'MI London', 'The Oval, London', HUN, '#1F55D6'], ['LSP', 'London Spirit', 'Spirit', "Lord's, London", HUN, '#0B2A6F'],
  ['MSG', 'Manchester Super Giants', 'Super Giants', 'Old Trafford, Manchester', HUN, '#C8102E'], ['SUL', 'Sunrisers Leeds', 'Sunrisers', 'Headingley, Leeds', HUN, '#F26522'],
  ['BPH', 'Birmingham Phoenix', 'Phoenix', 'Edgbaston, Birmingham', HUN, '#F26B21'], ['TRT', 'Trent Rockets', 'Rockets', 'Trent Bridge, Nottingham', HUN, '#222222'],
  ['SOB', 'Southern Brave', 'Brave', 'The Rose Bowl, Southampton', HUN, '#E10600'], ['WEF', 'Welsh Fire', 'Fire', 'Sophia Gardens, Cardiff', HUN, '#E4002B'],
  ['LAK', 'Los Angeles Knight Riders', 'Knight Riders', 'Grand Prairie Stadium, Dallas', MLC, '#4B2A7B'], ['MNY', 'MI New York', 'MI New York', 'Church Street Park, Morrisville', MLC, '#1F55D6'],
  ['SEA', 'Seattle Orcas', 'Orcas', 'Grand Prairie Stadium, Dallas', MLC, '#0B7A4B'], ['TSK', 'Texas Super Kings', 'Super Kings', 'Grand Prairie Stadium, Dallas', MLC, '#F2C200'],
  ['SHW', 'Sharjah Warriorz', 'Warriorz', 'Sharjah Cricket Stadium, Sharjah', ILT, '#6A2C91'], ['MIE', 'MI Emirates', 'MI Emirates', 'Sheikh Zayed Stadium, Abu Dhabi', ILT, '#1F55D6'],
];
// Codes the made-up teams used before, so balls already stored under them still read.
const OLD = ['DEL', 'KOL', 'BLR', 'HYD', 'PUN', 'JAI', 'AHM', 'LKO', 'IND', 'NAG', 'SUR', 'VIZ', 'KOC', 'MDU', 'CBE', 'ERD', 'SLM', 'TRI', 'MYS', 'MNG', 'GOA', 'NSK', 'RNC', 'PAT', 'BHU', 'GUW', 'SHM', 'AMR', 'KAN', 'VAR', 'AGR', 'UDR', 'JOD', 'RJK', 'VDR', 'DHN', 'SRN', 'JAM', 'PDY', 'TVM', 'VEL', 'TNV', 'HUB', 'AUR', 'RPR', 'GWL'];

FRANCHISES.forEach(([code, name, short, , , color], i) => {
  TEAMS[code] = {
    code, name, short, color, img: `/teams/${code}.webp`,
    // 23 first names and 29 surnames are coprime, so no full name ever repeats.
    players: Array.from({ length: 11 }, (_, k) => { const n = i * 11 + k; return `${FIRST[n % FIRST.length]} ${LAST[n % LAST.length]}`; }),
  };
});
const alias = (old, code) => { if (!(old in TEAMS)) Object.defineProperty(TEAMS, old, { value: TEAMS[code], enumerable: false }); };
OLD.forEach((old, i) => alias(old, FRANCHISES[i][0]));
alias('CHN', 'CSK'); alias('MUM', 'MI');

/** The first `count` matches: the original demo first, then d02, d03, ... */
export function demoMatches(count) {
  const n = Math.max(1, Math.min(count, 1 + FRANCHISES.length / 2));
  const rest = Array.from({ length: n - 1 }, (_, i) => {
    const [a, , , venue, league] = FRANCHISES[i * 2];
    const [b] = FRANCHISES[i * 2 + 1];
    return {
      id: `d${String(i + 2).padStart(2, '0')}`,
      title: league,
      teamA: a,
      teamB: b,
      venue,
      oversPerInnings: i % 4 === 3 ? 50 : null, // every fourth one is a 50-over game
    };
  });
  return [DEMO_MATCH, ...rest];
}

// ---------------- featured matches (the Home carousel) ----------------
// Real team names on the carousel art, played out by the same simulator. Every player is
// made up, so no real cricketer is ever given a score they didn't make. Marked "Simulated".
const SQUAD = {
  AUS: [['Liam', 'Jake', 'Mitch', 'Cooper', 'Riley', 'Hamish', 'Callum', 'Fraser', 'Lachlan', 'Brodie', 'Declan'], ['Whitlock', 'Harrow', 'Pemberton', 'Kingsley', 'Ashby', 'Croft', 'Redmond', 'Talbot', 'Merritt', 'Dunmore', 'Fairley']],
  NZ: [['Finn', 'Hugo', 'Angus', 'Theo', 'Kieran', 'Ollie', 'Rangi', 'Blake', 'Tane', 'Corey', 'Logan'], ['Marsden', 'Pryor', 'Hollis', 'Wakefield', 'Rennie', 'Batty', 'Tawhiri', 'Gillies', 'Moana', 'Sutter', 'Ferris']],
  IN: [['Aakash', 'Rohit', 'Siddhant', 'Mayank', 'Abhinav', 'Shivam', 'Kuldeep', 'Harshit', 'Yuvan', 'Prasidh', 'Arnav'], ['Tiwari', 'Sharma', 'Rathore', 'Bhalla', 'Dhillon', 'Kohli', 'Saini', 'Rana', 'Sood', 'Krishnan', 'Bedi']],
  SL: [['Kasun', 'Dinesh', 'Pathum', 'Charith', 'Nuwan', 'Lahiru', 'Dushan', 'Ramesh', 'Asitha', 'Tharindu', 'Malith'], ['Perera', 'Fernando', 'Silva', 'Jayasuriya', 'Rajapaksa', 'Bandara', 'Wickrama', 'Gunaratne', 'Dissanayake', 'Herath', 'Liyanage']],
  THU: [['Sam', 'Toby', 'Ned', 'Max', 'Archie', 'Jasper', 'Felix', 'Harvey', 'Rory', 'Jed', 'Zac'], ['Langford', 'Coyle', 'Bramley', 'Dowling', 'Ellery', 'Fitzroy', 'Gorman', 'Hatfield', 'Inglis', 'Jarrett', 'Keogh']],
  STR: [['Will', 'Ben', 'Charlie', 'Henry', 'Josh', 'Luke', 'Matt', 'Nate', 'Patrick', 'Ryan', 'Tom'], ['Ashworth', 'Barclay', 'Cottrell', 'Davenport', 'Emsley', 'Forbes', 'Garnett', 'Holloway', 'Ivers', 'Jessop', 'Kerridge']],
  KR: [['Andre', 'Jason', 'Kieron', 'Dwayne', 'Rakeem', 'Shai', 'Obed', 'Romario', 'Alzarri', 'Kavem', 'Jayden'], ['Clarke', 'Benjamin', 'Hope', 'Mitchell', 'Gayle', 'Braithwaite', 'Carter', 'Seales', 'Joseph', 'Hodge', 'Pooran']],
  GG: [['Zain', 'Aryan', 'Ollie', 'Rehan', 'Callum', 'Usman', 'Dawid', 'Fazal', 'Gus', 'Haider', 'Jordan'], ['Malik', 'Desai', 'Banton', 'Qureshi', 'Ferguson', 'Tariq', 'Wiese', 'Haq', 'Atkin', 'Ali', 'Cox']],
  INW: [['Ananya', 'Diya', 'Kavya', 'Meera', 'Riya', 'Sneha', 'Tanvi', 'Isha', 'Pooja', 'Shreya', 'Nandini'], ['Rao', 'Bhatia', 'Kulkarni', 'Menon', 'Gupta', 'Nair', 'Shetty', 'Pillai', 'Chawla', 'Reddy', 'Joshi']],
  SAW: [['Anri', 'Chloe', 'Lara', 'Mignon', 'Nadine', 'Sune', 'Tazmin', 'Ayanda', 'Nonku', 'Delmi', 'Zinzi'], ['Botha', 'Kruger', 'van Wyk', 'Steyn', 'Ntozakhe', 'Louw', 'Brits', 'Mlaba', 'de Klerk', 'Tucker', 'Malaba']],
};
const FEATURED_TEAMS = [
  ['THU', 'Sydney Thunder', 'Thunder', '#7AB929'], ['STR', 'Adelaide Strikers', 'Strikers', '#0F6FC6'],
  ['IN', 'India', 'India', '#1F55D6'], ['SL', 'Sri Lanka', 'Sri Lanka', '#1B2F6B'],
  ['KR', 'Knight Riders', 'Knight Riders', '#5B2A86'], ['GG', 'Gulf Giants', 'Gulf Giants', '#D9381E'],
  ['AUS', 'Australia', 'Australia', '#C9A400'], ['NZ', 'New Zealand', 'New Zealand', '#222831'],
  ['INW', 'India Women', 'India Women', '#1A73E8'], ['SAW', 'South Africa Women', 'South Africa Women', '#0B7A4B'],
];
const LOGO = { THU: 1, STR: 1, KR: 1, GG: 1 }; // national sides use their flag instead
for (const [code, name, short, color] of FEATURED_TEAMS) {
  const [first, last] = SQUAD[code];
  const img = LOGO[code] ? `/teams/${code}.webp` : undefined;
  TEAMS[code] = { code, name, short, color, ...(img && { img }), players: first.map((f, k) => `${f} ${last[k]}`) };
}

/** The five carousel matches. Ids start with "f" so season tables can leave them out. */
export function featuredMatches() {
  return [
    { id: 'f01', title: 'Big Bash League', teamA: 'THU', teamB: 'STR', venue: 'Sydney Showground Stadium, Sydney', oversPerInnings: null },
    { id: 'f02', title: 'India v Sri Lanka T20Is', teamA: 'IN', teamB: 'SL', venue: 'Eden Gardens, Kolkata', oversPerInnings: null },
    { id: 'f03', title: 'ILT20 Final', teamA: 'KR', teamB: 'GG', venue: 'Dubai International Stadium, Dubai', oversPerInnings: null },
    { id: 'f04', title: 'Australia v New Zealand', teamA: 'AUS', teamB: 'NZ', venue: 'Perth Stadium, Perth', oversPerInnings: 50 },
    { id: 'f05', title: 'India Women v South Africa Women', teamA: 'INW', teamB: 'SAW', venue: 'Chinnaswamy Stadium, Bengaluru', oversPerInnings: 50 },
  ];
}
export const isFeatured = (id) => /^f\d\d$/.test(id);
