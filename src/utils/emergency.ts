// Other useful nationwide helplines for India
export const INDIA_NATIONWIDE_HELPLINES = [
  { label: "Police", numbers: ["100", "112"] },
  { label: "Fire", numbers: ["101", "112"] },
  { label: "Women’s Helpline", numbers: ["1091"] },
  { label: "Child Helpline", numbers: ["1098"] },
  { label: "Railway Emergency", numbers: ["139"] },
];
export type EmergencyNumbers = {
  countryCode: string;
  countryName: string;
  police?: string;
  ambulance?: string;
  fire?: string;
};

export async function fetchEmergencyNumbers(lat: number, lng: number): Promise<EmergencyNumbers> {
  const r = await fetch(`/api/emergency-numbers?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`);
  if (!r.ok) throw new Error('Failed to fetch numbers');
  return r.json();
}

export async function sendEmergencyAlert(payload: {
  type: 'police' | 'ambulance' | 'sos';
  lat: number; lng: number; name?: string; userId?: string;
  contacts: { phone: string; channel: 'sms'|'whatsapp' }[];
  message?: string;
}) {
  const r = await fetch('/api/emergency-alert', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
  });
  return r.json();
}

export const i18n = {
  en: {
    sos: 'SOS', callPolice: 'Call Police', callAmbulance: 'Call Ambulance', emergencyContacts: 'Emergency Contacts',
    requestAmbulance: 'Request Ambulance', contacted: 'We have contacted help', failed: 'Failed to send alert',
    shareLocation: 'Share your live location with authorities',
  },
  hi: {
    sos: 'आपातकाल', callPolice: 'पुलिस को कॉल करें', callAmbulance: 'एम्बुलेंस को कॉल करें', emergencyContacts: 'आपातकालीन संपर्क',
    requestAmbulance: 'एम्बुलेंस का अनुरोध', contacted: 'हमने सहायता से संपर्क किया है', failed: 'अलर्ट भेजने में विफल',
    shareLocation: 'अपना लाइव लोकेशन अधिकारियों से साझा करें',
  },
};
