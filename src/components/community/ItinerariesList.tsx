import React, { useEffect, useMemo, useState } from 'react';
import { useCommunityItineraries } from '@/hooks/useCommunityItineraries';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { ExternalLink, Send, Trash2 } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

interface Props {
  communityId: string;
  isMember: boolean;
  isAdmin: boolean;
  focusId?: string;
}

export const ItinerariesList: React.FC<Props> = ({ communityId, isMember, isAdmin, focusId }) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const { itineraries, loading, shareItinerary, deleteItinerary, addSuggestion, deleteSuggestion } = useCommunityItineraries(communityId, true);
  const [sharePlanId, setSharePlanId] = useState('');
  const [shareNote, setShareNote] = useState('');
  const [suggestText, setSuggestText] = useState<Record<string, string>>({});
  const [openShare, setOpenShare] = useState(false);
  useEffect(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      const focus = sp.get('focus');
      if (focus) {
        setTimeout(() => {
          const el = document.getElementById(`itinerary-${focus}`);
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 300);
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!focusId) return;
    const el = document.getElementById(`itinerary-${focusId}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [focusId, itineraries.length]);

  const canModerate = (ownerId: string) => isAdmin || ownerId === user?.id;

  const extractPlanId = (value: string): string | null => {
    const v = value.trim();
    const uuidMatch = v.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
    return uuidMatch ? uuidMatch[0] : null;
  };

  const onShare = async () => {
    const id = extractPlanId(sharePlanId);
    if (!id) { toast({ title: 'Invalid plan reference', description: 'Paste a tour plan URL or ID containing a valid UUID.', variant: 'destructive' }); return; }
    await shareItinerary(id, shareNote.trim());
    setSharePlanId(''); setShareNote(''); setOpenShare(false);
  };

  return (
    <div className="space-y-4">
      {isMember && (
        <div className="flex justify-end">
          <Dialog open={openShare} onOpenChange={setOpenShare}>
            <DialogTrigger asChild>
              <Button>Share Itinerary</Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>Share an Itinerary for Feedback</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-2">
                  <Input
                    placeholder="Tour plan URL or ID"
                    value={sharePlanId}
                    onChange={e => setSharePlanId(e.target.value)}
                    onBlur={() => {
                      const id = extractPlanId(sharePlanId);
                      if (id && id !== sharePlanId.trim()) setSharePlanId(id);
                    }}
                    className="sm:flex-1"
                  />
                </div>
                <Textarea placeholder="Optional note (what feedback you want)" value={shareNote} onChange={e => setShareNote(e.target.value)} />
                <div className="text-xs text-muted-foreground">Tip: Open a plan and copy its ID from the URL.</div>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={() => setOpenShare(false)}>Cancel</Button>
                  <Button onClick={onShare} disabled={!sharePlanId.trim()}>Share</Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      )}

      {loading && <div className="text-sm text-muted-foreground">Loading itineraries…</div>}
      {!loading && itineraries.length === 0 && (
        <div className="text-sm text-muted-foreground">No itineraries yet.</div>
      )}

      {!loading && itineraries.map(it => (
        <Card id={`itinerary-${it.id}`} key={it.id} className="border-muted">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar className="h-8 w-8">
                  <AvatarImage src={it.author?.profile_picture_url || undefined} />
                  <AvatarFallback>{it.author?.name?.charAt(0) || 'U'}</AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <div className="font-medium truncate">{it.author?.name || it.user_id.slice(0,8)}</div>
                  <div className="text-xs text-muted-foreground">shared an itinerary</div>
                </div>
              </div>
              {canModerate(it.user_id) && (
                <Button variant="ghost" size="icon" onClick={() => deleteItinerary(it.id)} aria-label="Remove">
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>

            <div className="flex gap-3">
              <div className="h-20 w-32 rounded-md overflow-hidden ring-1 ring-border/60 bg-muted/30">
                {it.plan?.cover_image_url ? (
                  <img src={it.plan.cover_image_url} className="h-full w-full object-cover" />
                ) : (
                  <div className="h-full w-full grid place-items-center text-xs text-muted-foreground">No image</div>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-semibold truncate">{it.plan?.title || 'Itinerary'}</div>
                {it.note && <div className="text-sm text-muted-foreground whitespace-pre-line">{it.note}</div>}
                {!!it.plan?.id && (
                  <a className="inline-flex items-center text-sm text-primary hover:underline" href={`/tour-plan/${it.plan.id}`}>
                    <ExternalLink className="mr-1 h-3.5 w-3.5" /> View plan
                  </a>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-sm font-medium">Suggestions</div>
              <div className="space-y-2">
                {(it.suggestions || []).map(s => (
                  <div key={s.id} className="flex items-start gap-2">
                    <Avatar className="h-6 w-6">
                      <AvatarImage src={s.author?.profile_picture_url || undefined} />
                      <AvatarFallback>{s.author?.name?.charAt(0) || 'U'}</AvatarFallback>
                    </Avatar>
                    <div className="flex-1">
                      <div className="text-sm"><span className="font-medium">{s.author?.name || s.user_id.slice(0,6)}</span> <span className="text-muted-foreground">{s.suggestion}</span></div>
                    </div>
                    {(isAdmin || s.user_id === user?.id) && (
                      <Button variant="ghost" size="icon" onClick={() => deleteSuggestion(s.id)} aria-label="Delete suggestion">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                ))}
                {isMember && (
                  <div className="flex gap-2">
                    <Input
                      placeholder="Suggest places, timings, or transport hacks…"
                      value={suggestText[it.id] || ''}
                      onChange={e => setSuggestText(prev => ({ ...prev, [it.id]: e.target.value }))}
                    />
                    <Button onClick={async () => { const t = (suggestText[it.id] || '').trim(); if (!t) return; await addSuggestion(it.id, t); setSuggestText(prev => ({ ...prev, [it.id]: '' })); }} aria-label="Send suggestion">
                      <Send className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
};

export default ItinerariesList;
