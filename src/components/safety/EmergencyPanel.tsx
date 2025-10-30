import React, { useEffect, useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { useToast } from '@/hooks/use-toast';
import { useGeolocation } from '@/hooks/useGeolocation';
import { fetchEmergencyNumbers, sendEmergencyAlert, i18n, INDIA_NATIONWIDE_HELPLINES } from '@/utils/emergency';
import { Phone, ShieldAlert, Ambulance, Flame, Baby, Train, User } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

type Props = { open: boolean; onOpenChange: (v: boolean) => void; lang?: keyof typeof i18n };

const EmergencyPanel: React.FC<Props> = ({ open, onOpenChange, lang = 'en' }) => {
  const { coords } = useGeolocation();
  const [numbers, setNumbers] = useState<{ police?: string; ambulance?: string; fire?: string; countryName?: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();
  const { user } = useAuth();
  const t = i18n[lang] || i18n.en;
  const [contacts, setContacts] = useState<{ phone: string; channel: 'sms'|'whatsapp' }[]>([]);

  useEffect(() => {
    (async () => {
      if (user?.id) {
        const { data } = await (supabase as any).from('emergency_contacts').select('*').eq('user_id', user.id).order('created_at', { ascending: false });
        setContacts((data || []).map((d: any) => ({ phone: d.phone, channel: d.channel || 'sms' })));
      }
    })();
  }, [user?.id]);

  useEffect(() => {
    (async () => {
      if (!coords) return;
      try {
        const n = await fetchEmergencyNumbers(coords.lat, coords.lng);
        setNumbers(n);
      } catch {}
    })();
  }, [coords?.lat, coords?.lng]);

  const callLink = (num?: string) => (num ? `tel:${num}` : undefined);

  const triggerAlert = async (type: 'police'|'ambulance'|'sos') => {
    if (!coords) return;
    setLoading(true);
    try {
      const resp = await sendEmergencyAlert({ type, lat: coords.lat, lng: coords.lng, name: user?.email || 'Traveller', userId: user?.id, contacts });
      if (resp?.ok) toast({ title: t.contacted }); else toast({ title: t.failed, variant: 'destructive' });
    } catch {
      toast({ title: t.failed, variant: 'destructive' });
    } finally { setLoading(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t.sos} • {numbers?.countryName || '—'}</DialogTitle>
          <DialogDescription>{t.shareLocation}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Button className="bg-red-600 hover:bg-red-700" disabled={!numbers?.police || loading} asChild>
              <a href={callLink(numbers?.police)}><ShieldAlert className="mr-2 h-4 w-4" /> {t.callPolice}{numbers?.police ? ` (${numbers.police})` : ''}</a>
            </Button>
            <Button className="bg-orange-600 hover:bg-orange-700" disabled={!numbers?.ambulance || loading} asChild>
              <a href={callLink(numbers?.ambulance)}><Ambulance className="mr-2 h-4 w-4" /> {t.callAmbulance}{numbers?.ambulance ? ` (${numbers.ambulance})` : ''}</a>
            </Button>
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Phone className="h-4 w-4" /> {t.emergencyContacts}
          </div>
          {/* India-wide helplines with icons */}
          <div className="rounded-md border bg-muted/50 p-3">
            <div className="font-semibold mb-2 text-sm">Other Useful Nationwide Numbers (India)</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {INDIA_NATIONWIDE_HELPLINES.map((h, i) => (
                <div key={h.label} className="flex items-center gap-2 text-sm">
                  {h.label === 'Fire' && <Flame className="text-orange-500 h-4 w-4" />}
                  {h.label === 'Women’s Helpline' && <User className="text-pink-500 h-4 w-4" />}
                  {h.label === 'Child Helpline' && <Baby className="text-blue-400 h-4 w-4" />}
                  {h.label === 'Railway Emergency' && <Train className="text-green-600 h-4 w-4" />}
                  {h.label === 'Police' && <ShieldAlert className="text-red-600 h-4 w-4" />}
                  <span className="font-medium">{h.label}:</span>
                  <span>{h.numbers.join(', ')}</span>
                  <a
                    href={`tel:${h.numbers[0]}`}
                    className="ml-2 px-2 py-1 rounded bg-blue-100 hover:bg-blue-200 text-blue-700 font-medium text-xs border border-blue-200"
                    style={{ textDecoration: 'none' }}
                  >
                    Call
                  </a>
                </div>
              ))}
            </div>
          </div>
          <Separator />
          <div className="grid grid-cols-3 gap-2">
            <Button variant="destructive" onClick={() => triggerAlert('police')} disabled={loading}>{t.callPolice}</Button>
            <Button variant="destructive" onClick={() => triggerAlert('ambulance')} disabled={loading}>{t.callAmbulance}</Button>
            <Button variant="destructive" onClick={() => triggerAlert('sos')} disabled={loading}>{t.sos}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default EmergencyPanel;
