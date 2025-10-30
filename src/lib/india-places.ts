export const INDIA_STATES: string[] = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh',
  'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand',
  'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur',
  'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan',
  'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh',
  'Uttarakhand', 'West Bengal',
  'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry'
];

export const INDIA_STATE_PLACES: Record<string, string[]> = {
  'Kerala': [
    'Munnar', 'Alleppey', 'Kumarakom', 'Kochi', 'Wayanad', 'Thekkady',
    'Kovalam', 'Varkala', 'Athirapally Falls', 'Bekal', 'Thrissur', 'Poovar'
  ],
  'Karnataka': [
    'Coorg', 'Mysuru', 'Bengaluru', 'Hampi', 'Gokarna', 'Chikmagalur',
    'Udupi', 'Murudeshwar', 'Badami', 'Jog Falls'
  ],
  'Tamil Nadu': [
    'Chennai', 'Mahabalipuram', 'Pondicherry', 'Ooty', 'Kodaikanal', 'Madurai',
    'Rameswaram', 'Thanjavur', 'Yelagiri', 'Courtallam'
  ],
  'Goa': [
    'Baga', 'Calangute', 'Candolim', 'Anjuna', 'Vagator', 'Palolem', 'Colva',
    'Old Goa', 'Dudhsagar Falls'
  ],
  'Maharashtra': [
    'Mumbai', 'Pune', 'Mahabaleshwar', 'Lonavala', 'Alibaug', 'Nashik',
    'Aurangabad', 'Ajanta Caves', 'Ellora Caves'
  ],
  'Rajasthan': [
    'Jaipur', 'Udaipur', 'Jaisalmer', 'Jodhpur', 'Pushkar', 'Mount Abu',
    'Bikaner', 'Chittorgarh'
  ],
  'Uttarakhand': [
    'Nainital', 'Mussoorie', 'Rishikesh', 'Haridwar', 'Auli', 'Jim Corbett', 'Valley of Flowers'
  ],
  'Himachal Pradesh': [
    'Shimla', 'Manali', 'Dharamshala', 'Dalhousie', 'Kasauli', 'Spiti Valley', 'Kullu'
  ],
  'Gujarat': [
    'Ahmedabad', 'Dwarka', 'Somnath', 'Gir National Park', 'Kutch', 'Saputara', 'Statue of Unity'
  ],
  'West Bengal': [
    'Kolkata', 'Darjeeling', 'Sundarbans', 'Kalimpong', 'Digha'
  ],
  'Uttar Pradesh': [
    'Agra', 'Varanasi', 'Lucknow', 'Prayagraj', 'Mathura', 'Vrindavan', 'Sarnath'
  ],
  'Madhya Pradesh': [
    'Khajuraho', 'Orchha', 'Gwalior', 'Bhopal', 'Indore', 'Sanchi', 'Bandhavgarh', 'Kanha'
  ],
  'Telangana': [
    'Hyderabad', 'Warangal', 'Nagarjuna Sagar', 'Basar'
  ],
  'Andhra Pradesh': [
    'Vizag', 'Araku Valley', 'Tirupati', 'Lepakshi', 'Vijayawada'
  ],
  'Odisha': [
    'Bhubaneswar', 'Puri', 'Konark', 'Chilika Lake', 'Simlipal'
  ],
  'Assam': [
    'Guwahati', 'Kaziranga', 'Majuli', 'Jorhat'
  ],
  'Jammu and Kashmir': [
    'Srinagar', 'Gulmarg', 'Pahalgam', 'Sonmarg'
  ],
  'Ladakh': [
    'Leh', 'Pangong Lake', 'Nubra Valley', 'Tso Moriri'
  ],
  'Sikkim': [
    'Gangtok', 'Tsomgo Lake', 'Nathula Pass', 'Pelling', 'Lachung'
  ],
  'Meghalaya': [
    'Shillong', 'Cherrapunji', 'Mawlynnong', 'Dawki'
  ],
  'Punjab': [
    'Amritsar', 'Wagah Border', 'Chandigarh', 'Patiala'
  ],
  'Delhi': [
    'Red Fort', 'Qutub Minar', 'India Gate', 'Lotus Temple', 'Humayun’s Tomb'
  ],
  'Puducherry': [
    'French Quarter', 'Auroville', 'Paradise Beach'
  ]
};

export function normalizeText(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function levenshtein(a: string, b: string): number {
  const an = a ? a.length : 0;
  const bn = b ? b.length : 0;
  if (an === 0) return bn;
  if (bn === 0) return an;
  const matrix: number[][] = Array.from({ length: an + 1 }, () => Array(bn + 1).fill(0));
  for (let i = 0; i <= an; i++) matrix[i][0] = i;
  for (let j = 0; j <= bn; j++) matrix[0][j] = j;
  for (let i = 1; i <= an; i++) {
    for (let j = 1; j <= bn; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }
  return matrix[an][bn];
}
